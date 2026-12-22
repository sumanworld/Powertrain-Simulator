// Headless route runner: drives the simulator's own DriveSim along a route with a scripted driver
// and records what each part of the gearbox had to carry.
import { DriveSim, PartCondition } from '../../sim/physics';
import { groupsForGear, STAGE_RATIOS } from '../../sim/gearbox';
import { RouteSettings, buildRoute } from './route';

export const DT = 0.005;
export const RAW_HZ = 1 / DT;

export interface DriverSettings {
  /** Accelerator position while driving, 0..1. */
  accelerator: number;
  /** 0 = automatic. */
  launchGear: 0 | 1 | 2;
  program: 'standard' | 'eco' | 'power';
  skipShift: boolean;
  ecoRoll: boolean;
}
export const DEFAULT_DRIVER: DriverSettings = { accelerator: 0.8, launchGear: 0, program: 'standard', skipShift: true, ecoRoll: true };

export type PartId = 'output' | 'gears' | 'range' | 'clutch' | 'brake';
export const PARTS: Record<PartId, { name: string; unit: string; note: string }> = {
  output: { name: 'Output shaft', unit: 'relative', note: 'Every gear loads it. Torque is highest in the low gears.' },
  gears: { name: 'Countershaft gears', unit: 'relative', note: 'Unloaded in the direct gears 6 and 12.' },
  range: { name: 'Range group', unit: 'relative', note: 'Multiplies torque in gears 1 to 6 only.' },
  clutch: { name: 'Clutch lining', unit: 'kJ/km', note: 'Slip energy from starts and gear changes.' },
  brake: { name: 'Countershaft brake', unit: 'kJ/km', note: 'Energy taken out of the input side on upshifts.' }
};
export const TORQUE_PARTS = ['output', 'gears', 'range'] as const;
export type TorquePart = (typeof TORQUE_PARTS)[number];

/** Torque bins used for the damage sums, per part. Narrow, so the exponent can change without a new run. */
export const DAMAGE_BIN: Record<TorquePart, number> = { output: 250, gears: 25, range: 50 };
const DAMAGE_BINS = 200;

/** Heatmap bins (gearbox input). */
export const HEAT = { t0: -1600, dt: 200, nt: 21, n0: 600, dn: 100, nn: 16 };

/** Raw log columns, one value per 5 ms step. */
export interface RawLog {
  torque: Float32Array;
  engine: Float32Array;
  input: Float32Array;
  speed: Float32Array;
  gear: Int8Array;
  /** 1 while a gear change is running. */
  shifting: Uint8Array;
  length: number;
}

export interface TracePt {
  t: number;
  km: number;
  speed: number;
  gear: number;
  torque: number;
}

export interface RouteResult {
  finished: boolean;
  problem: string;
  km: number;
  hours: number;
  fuelL100: number;
  clutchKJ: number;
  brakeKJ: number;
  launches: number;
  shifts: number;
  /** Revolutions per torque bin, [gear 0..12][bin], for each torque-loaded part. */
  revs: Record<TorquePart, number[][]>;
  kmByGear: number[];
  clutchByGear: number[];
  /** Seconds at each input torque and speed, [gear][torque bin * nn + speed bin]. */
  heat: number[][];
  trace: TracePt[];
  /** One value per second of driving. */
  perSecond: { slipKJ: number[]; gearLossKW: number[]; inputRpm: number[]; retarderKW: number[]; speedKmh: number[] };
  raw?: RawLog;
}

export interface RunOptions {
  driver?: Partial<DriverSettings>;
  condition?: Partial<PartCondition>;
  raw?: boolean;
  /** Stop recording raw data after this many seconds. */
  rawSeconds?: number;
}

/** Gear and bearing losses that grow with torque: 0.7% direct, 3.3% through the countershaft (two meshes at 98.6% plus 0.5% bearings, EU 2017/2400 Annex VI). */
const LOSS_DIRECT = 0.007;
const LOSS_COUNTERSHAFT = 1 - 0.986 * 0.986 + 0.005;
/** One planetary stage at 99.3%. */
const LOSS_RANGE = 0.007;

export function runRoute(settings: RouteSettings, o: RunOptions = {}): RouteResult {
  const driver = { ...DEFAULT_DRIVER, ...o.driver };
  const s = new DriveSim();
  s.preset('launch');
  s.shiftStretch = 1;
  s.launchGearOverride = driver.launchGear;
  s.driveProgram = driver.program;
  s.skipShiftEnabled = driver.skipShift;
  s.ecoRollEnabled = driver.ecoRoll;
  Object.assign(s.condition, o.condition);

  const grid = () => Array.from({ length: 13 }, () => new Array(DAMAGE_BINS).fill(0));
  const revs: Record<TorquePart, number[][]> = { output: grid(), gears: grid(), range: grid() };
  const heat = Array.from({ length: 13 }, () => new Array(HEAT.nt * HEAT.nn).fill(0));
  const kmByGear = new Array(13).fill(0);
  const clutchByGear = new Array(13).fill(0);
  const per = { slipKJ: [] as number[], gearLossKW: [] as number[], inputRpm: [] as number[], retarderKW: [] as number[], speedKmh: [] as number[] };
  const sec = { slip: 0, loss: 0, rpm: 0, ret: 0, n: 0 };
  const trace: TracePt[] = [];
  const rawMax = o.raw ? Math.round((o.rawSeconds ?? 3600) * RAW_HZ) : 0;
  const raw: RawLog | undefined = o.raw
    ? {
        torque: new Float32Array(rawMax),
        engine: new Float32Array(rawMax),
        input: new Float32Array(rawMax),
        speed: new Float32Array(rawMax),
        gear: new Int8Array(rawMax),
        shifting: new Uint8Array(rawMax),
        length: 0
      }
    : undefined;

  let steps = 0;
  let distance = 0;
  let clutchKJ = 0;
  let brakeKJ = 0;
  let fuelL = 0;
  let problem = '';
  let sync: unknown = null;

  const add = (part: TorquePart, gear: number, torque: number, turns: number) => {
    revs[part][gear][Math.min(DAMAGE_BINS - 1, Math.floor(torque / DAMAGE_BIN[part]))] += turns;
  };

  const record = () => {
    const gear = s.gear;
    const slipKJ = s.heat * DT;
    let lossKW = 0;
    if (gear > 0 && !s.ecoRollActive) {
      const ratio = s.ratio();
      const g = groupsForGear(gear)!;
      const torque = Math.abs(s.tc);
      const inTurns = (s.input / 60) * DT;
      const split = STAGE_RATIOS.splitter[g.splitter];
      const direct = g.splitter === 'H' && g.main === 3;
      if (torque > 1) {
        add('output', gear, torque * ratio, inTurns / ratio);
        if (!direct) add('gears', gear, torque * split, inTurns / split);
        if (g.range === 'L') {
          const upstream = split * STAGE_RATIOS.main[String(g.main)];
          add('range', gear, torque * upstream, inTurns / upstream);
        }
      }
      lossKW = ((torque * s.input) / 9549.3) * ((direct ? LOSS_DIRECT : LOSS_COUNTERSHAFT) + (g.range === 'L' ? LOSS_RANGE : 0));
      const ti = Math.floor((s.tc - HEAT.t0) / HEAT.dt);
      const ni = Math.floor((s.input - HEAT.n0) / HEAT.dn);
      if (torque > 1 && ti >= 0 && ti < HEAT.nt && ni >= 0 && ni < HEAT.nn) heat[gear][ti * HEAT.nn + ni] += DT;
      clutchByGear[gear] += slipKJ;
    }
    kmByGear[Math.max(0, gear)] += (s.v * DT) / 1000;
    distance += s.v * DT;
    clutchKJ += slipKJ;
    fuelL += (s.result().fuelLph / 3600) * DT;
    if (s.lastSync && s.lastSync !== sync) {
      sync = s.lastSync;
      brakeKJ += s.lastSync.brakeKJ;
    }
    if (raw && raw.length < rawMax) {
      const i = raw.length++;
      raw.torque[i] = s.tc;
      raw.engine[i] = s.rpm();
      raw.input[i] = s.input;
      raw.speed[i] = s.v * 3.6;
      raw.gear[i] = s.ecoRollActive ? 0 : gear;
      raw.shifting[i] = s.job ? 1 : 0;
    }
    sec.slip += slipKJ;
    sec.loss += lossKW;
    sec.rpm += s.input;
    sec.ret += s.sinkPower.retarder;
    if (++sec.n === RAW_HZ) {
      per.slipKJ.push(sec.slip);
      per.gearLossKW.push(sec.loss / sec.n);
      per.inputRpm.push(sec.rpm / sec.n);
      per.retarderKW.push(sec.ret / sec.n);
      per.speedKmh.push(s.v * 3.6);
      trace.push({ t: steps * DT, km: distance / 1000, speed: s.v * 3.6, gear: Math.max(0, gear), torque: s.tc });
      sec.slip = sec.loss = sec.rpm = sec.ret = sec.n = 0;
    }
    steps++;
  };

  for (const g of buildRoute(settings)) {
    const start = distance;
    const t0 = steps;
    s.mass = g.massKg;
    s.grade = g.gradePct;
    s.speedLimit = g.speedKmh;
    const target = g.speedKmh / 3.6;
    for (;;) {
      const left = g.lengthM - (distance - start);
      if (g.stop ? left < 3 && s.v < 0.05 : left <= 0) break;
      const over = s.v - target;
      s.throttle = driver.accelerator;
      s.brake = 0;
      s.engineBrakeStage = 0;
      s.retarderStage = 0;
      // Descents: engine brake and retarder first, the service brake only if speed still runs away.
      // EcoRoll is allowed to overshoot the limit a little before the driver intervenes.
      const margin = s.ecoRollActive ? 1.6 : 0.6;
      if (over > margin && g.gradePct < -0.5) {
        s.throttle = 0;
        s.engineBrakeStage = over > 1.5 ? 3 : 2;
        s.retarderStage = Math.max(1, Math.min(5, Math.ceil(over * 2)));
        if (over > 4) s.brake = 0.2;
      }
      if (g.stop && (s.v * s.v) / 2 >= left - 3) {
        s.throttle = 0;
        s.engineBrakeStage = 2;
        s.brake = 0.3 - Math.min(0, g.gradePct) * 0.03;
      }
      if (g.stop && left < 3) {
        s.throttle = 0;
        s.brake = 0.5;
      }
      s.step(DT);
      record();
      if ((steps - t0) * DT > 60 + (g.lengthM / 1000) * 900) {
        problem = `The truck could not finish a ${g.gradePct.toFixed(1)}% section at ${Math.round(g.massKg / 1000)} t.`;
        break;
      }
    }
    if (problem) break;
    if (g.stop) {
      s.throttle = 0;
      s.engineBrakeStage = 0;
      s.retarderStage = 0;
      s.brake = 0.6;
      for (let i = 0; i < 12 * RAW_HZ; i++) {
        s.step(DT);
        record();
      }
    }
  }

  const duty = s.monitor.summary();
  const km = distance / 1000;
  return {
    finished: !problem,
    problem,
    km,
    hours: (steps * DT) / 3600,
    fuelL100: km > 0 ? (fuelL / km) * 100 : 0,
    clutchKJ,
    brakeKJ,
    launches: duty.launches,
    shifts: duty.shifts,
    revs,
    kmByGear,
    clutchByGear,
    heat,
    trace,
    perSecond: per,
    raw
  };
}

/** Reference torque per part. It only sets the scale; ratios between routes do not depend on it. */
const T_REF: Record<TorquePart, number> = { output: 10000, gears: 2000, range: 5000 };

/** Σ revolutions × (T/Tref)^k, per gear. */
export function damageByGear(r: RouteResult, part: TorquePart, k: number): number[] {
  const w = DAMAGE_BIN[part];
  return r.revs[part].map((bins) => bins.reduce((sum, n, i) => (n ? sum + n * Math.pow(((i + 0.5) * w) / T_REF[part], k) : sum), 0));
}
const total = (a: number[]) => a.reduce((x, y) => x + y, 0);

/** Load per km on one part: torque damage for shafts and gears, kJ for the friction parts. */
export function loadPerKm(r: RouteResult, part: PartId, k: number): number {
  if (part === 'clutch') return r.clutchKJ / r.km;
  if (part === 'brake') return r.brakeKJ / r.km;
  return total(damageByGear(r, part, k)) / r.km;
}

/** Constant torque that would do the same damage in the same number of turns, Nm. */
export function equivalentTorque(r: RouteResult, part: TorquePart, k: number): number {
  const turns = total(r.revs[part].map(total));
  return turns ? T_REF[part] * Math.pow(total(damageByGear(r, part, k)) / turns, 1 / k) : 0;
}
