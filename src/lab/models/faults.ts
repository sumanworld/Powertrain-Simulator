// Adds one fault to the simulated gearbox, logs the result, and asks how well each signal separates
// faulty trucks from healthy ones.
import { PartCondition } from '../../sim/physics';
import { RouteSettings } from './route';
import { RawLog, RAW_HZ, runRoute } from './run';
import { auc, mean, rng } from './stats';

export type FaultId = 'air' | 'brake' | 'worn' | 'drag' | 'sensor';
export type FeatureId = 'shiftTime' | 'slowRate' | 'slip' | 'ratioError';

export const FAULTS: Record<FaultId, { name: string; blurb: string; unit: string; max: number; step: number; start: number; best: FeatureId }> = {
  air: { name: 'Slow actuator (air leak)', blurb: 'The clutch and shift actuators take longer to move.', unit: '% slower', max: 60, step: 5, start: 20, best: 'shiftTime' },
  brake: { name: 'Weak countershaft brake', blurb: 'The input side slows down less quickly on upshifts.', unit: '% weaker', max: 60, step: 5, start: 20, best: 'slowRate' },
  worn: { name: 'Worn clutch', blurb: 'The clutch can hold less torque and slips under load.', unit: '% less grip', max: 50, step: 5, start: 25, best: 'slip' },
  drag: { name: 'Dragging clutch', blurb: 'The clutch does not open fully, so the engine keeps pulling the input shaft.', unit: 'Nm drag', max: 60, step: 5, start: 20, best: 'slowRate' },
  sensor: { name: 'Speed sensor drift', blurb: 'Gearbox input speed reads slightly high.', unit: '% high', max: 3, step: 0.25, start: 1, best: 'ratioError' }
};
export const FAULT_IDS = Object.keys(FAULTS) as FaultId[];

export const FEATURES: Record<FeatureId, { name: string; unit: string; digits: number }> = {
  shiftTime: { name: 'Gear change time', unit: 's', digits: 2 },
  slowRate: { name: 'Input slow-down rate', unit: 'rpm/s', digits: 0 },
  slip: { name: 'Slip while pulling in gear', unit: 'rpm', digits: 1 },
  ratioError: { name: 'Engine vs input speed, clutch closed', unit: '%', digits: 2 }
};
export const FEATURE_IDS = Object.keys(FEATURES) as FeatureId[];

export interface FaultSettings {
  fault: FaultId;
  severity: number;
  hz: number;
}
export const DEFAULT_FAULT: FaultSettings = { fault: 'brake', severity: 20, hz: 10 };

const TEST_ROUTE: RouteSettings = { km: 2.4, hill: 1, hillKm: 0.6, stopKm: 0.6, speed: 55, massT: 25, massDownT: 25 };

function condition(f: FaultId, sev: number): Partial<PartCondition> {
  if (f === 'air') return { actuatorSlow: 1 + sev / 100 };
  if (f === 'brake') return { csBrake: 1 - sev / 100 };
  if (f === 'worn') return { clutchCapacity: 1 - sev / 100 };
  if (f === 'drag') return { clutchDrag: sev };
  return {};
}

export type Row = { truck: number; faulty: number; shift: number; from: number; to: number } & Record<FeatureId, number>;

/** One row per upshift, using only what a logger at `hz` would have recorded. */
function features(raw: RawLog, hz: number, drift: number, truck: number, faulty: number, r: ReturnType<typeof rng>): Row[] {
  const step = Math.max(1, Math.round(RAW_HZ / hz));
  const dt = step / RAW_HZ;
  const rows: Row[] = [];
  const input = (i: number) => raw.input[i] * (1 + drift / 100) + r.normal() * 2;
  const engine = (i: number) => raw.engine[i] + r.normal() * 2;
  let prevGear = 0;
  let from = 0;
  let changing = false;
  let n = 0;
  let rate = 0;
  let prevIn = NaN;
  let slip: number[] = [];
  let ratio: number[] = [];
  let open: Row | null = null;
  const close = () => {
    if (open && ratio.length > 2) {
      open.slip = Math.max(0, mean(slip));
      open.ratioError = mean(ratio) * 100;
      rows.push(open);
    }
    open = null;
  };
  for (let i = Math.floor(r.u() * step); i < raw.length; i += step) {
    const now = !!raw.shifting[i];
    const ni = input(i);
    const ne = engine(i);
    if (now && !changing) {
      close();
      from = prevGear;
      n = 0;
      rate = 0;
      prevIn = NaN;
    }
    if (now) {
      n++;
      if (raw.gear[i] === 0) {
        if (!Number.isNaN(prevIn)) rate = Math.max(rate, (prevIn - ni) / dt);
        prevIn = ni;
      }
    }
    if (!now && changing && raw.gear[i] > from && from > 0) {
      open = { truck, faulty, shift: rows.length + 1, from, to: raw.gear[i], shiftTime: n * dt, slowRate: rate, slip: 0, ratioError: 0 };
      slip = [];
      ratio = [];
    }
    if (!now && raw.gear[i] > 0) {
      prevGear = raw.gear[i];
      if (open && raw.torque[i] > 300) {
        slip.push(ne - ni);
        ratio.push((ni - ne) / ne);
      }
    }
    changing = now;
  }
  close();
  return rows;
}

interface Truck {
  raw: RawLog;
  drift: number;
}

/** Trucks differ a little even when healthy: mass, driver, and a few percent on every part. */
function makeTrucks(count: number, fault: FaultId | null, severity: number, seed: number): Truck[] {
  const r = rng(seed);
  return Array.from({ length: count }, () => {
    const massT = 18 + 20 * r.u();
    const base: PartCondition = { csBrake: r.logn(0.05), clutchCapacity: r.logn(0.05), clutchDrag: 3 * r.u(), actuatorSlow: r.logn(0.04) };
    if (fault && fault !== 'sensor') {
      const c = condition(fault, severity);
      if (c.csBrake) base.csBrake *= c.csBrake;
      if (c.clutchCapacity) base.clutchCapacity *= c.clutchCapacity;
      if (c.actuatorSlow) base.actuatorSlow *= c.actuatorSlow;
      if (c.clutchDrag) base.clutchDrag += c.clutchDrag;
    }
    const raw = runRoute({ ...TEST_ROUTE, massT, massDownT: massT }, { raw: true, rawSeconds: 420, condition: base, driver: { accelerator: 0.7 + 0.3 * r.u() } }).raw!;
    return { raw, drift: r.normal() * 0.1 + (fault === 'sensor' ? severity : 0) };
  });
}

function rowsFor(trucks: Truck[], hz: number, faulty: number, seed: number): Row[] {
  const r = rng(seed);
  return trucks.flatMap((t, i) => features(t.raw, hz, t.drift, i + 1 + faulty * trucks.length, faulty, r));
}

/** How well a signal separates the groups, whichever direction the fault moves it. */
function separate(bad: number[], good: number[]) {
  const a = auc(bad, good);
  return Math.max(a, 1 - a);
}
const truckMeans = (rows: Row[], f: FeatureId) => [...new Set(rows.map((x) => x.truck))].map((t) => mean(rows.filter((x) => x.truck === t).map((x) => x[f])));

export interface FaultResult {
  best: FeatureId;
  perShift: Record<FeatureId, number>;
  perTruck: Record<FeatureId, number>;
  healthyMean: number;
  faultyMean: number;
  byRate: { hz: number; perShift: number; perTruck: number }[];
  rows: Row[];
  /** The same gear change with and without the fault. */
  overlay: { t: number[]; healthy: number[]; faulty: number[] };
  trucks: number;
}

function firstUpshift(raw: RawLog, drift: number) {
  let at = 0;
  for (let i = 1; i < raw.length; i++)
    if (raw.shifting[i] && !raw.shifting[i - 1] && raw.gear[i] >= 3) {
      at = i;
      break;
    }
  const v: number[] = [];
  for (let i = at - 60; i < at + 500; i += 4) v.push(raw.input[Math.max(0, i)] * (1 + drift / 100));
  return v;
}

export const FAULT_TRUCKS = 10;

export function runFaults(o: FaultSettings): FaultResult {
  const good = makeTrucks(FAULT_TRUCKS, null, 0, 11);
  // Different trucks, not the same ones with a fault added: that is what a fleet comparison sees.
  const bad = makeTrucks(FAULT_TRUCKS, o.fault, o.severity, 97);
  const best = FAULTS[o.fault].best;
  const g = rowsFor(good, o.hz, 0, 5);
  const b = rowsFor(bad, o.hz, 1, 6);
  const perShift = {} as Record<FeatureId, number>;
  const perTruck = {} as Record<FeatureId, number>;
  for (const f of FEATURE_IDS) {
    perShift[f] = separate(b.map((x) => x[f]), g.map((x) => x[f]));
    perTruck[f] = separate(truckMeans(b, f), truckMeans(g, f));
  }
  const byRate = [1, 2, 5, 10, 20, 50].map((hz) => {
    const gg = rowsFor(good, hz, 0, 7);
    const bb = rowsFor(bad, hz, 1, 8);
    return { hz, perShift: separate(bb.map((x) => x[best]), gg.map((x) => x[best])), perTruck: separate(truckMeans(bb, best), truckMeans(gg, best)) };
  });
  const same = (c: Partial<PartCondition>) => runRoute({ ...TEST_ROUTE, km: 0.6 }, { raw: true, rawSeconds: 60, condition: c }).raw!;
  const healthy = firstUpshift(same({}), 0);
  const faulty = firstUpshift(same(condition(o.fault, o.severity)), o.fault === 'sensor' ? o.severity : 0);
  return {
    best,
    perShift,
    perTruck,
    healthyMean: mean(g.map((x) => x[best])),
    faultyMean: mean(b.map((x) => x[best])),
    byRate,
    rows: [...g, ...b],
    overlay: { t: healthy.map((_, i) => (i * 4 - 60) / RAW_HZ), healthy, faulty },
    trucks: FAULT_TRUCKS
  };
}
