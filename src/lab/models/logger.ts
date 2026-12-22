// What a telematics logger does to perfect signals, and what that does to the per-trip KPIs.
import { RATIOS } from '../../sim/physics';
import { RawLog, RAW_HZ } from './run';
import { rng } from './stats';

export interface LoggerSettings {
  hz: number;
  /** Constant torque error, %. */
  torqueBias: number;
  /** Random speed error, rpm (one standard deviation). */
  speedNoise: number;
  /** Share of time lost in gaps, %. */
  gaps: number;
  /** Gearbox input speed is missing, so engine speed is used in its place. */
  engineSpeedFallback: boolean;
}
export const DEFAULT_LOGGER: LoggerSettings = { hz: 10, torqueBias: 0, speedNoise: 2, gaps: 0, engineSpeedFallback: false };

export interface Kpis {
  distanceKm: number;
  shifts: number;
  outputTeq: number;
  outputDamage: number;
  clutchKJ: number;
  peakTorque: number;
  /** Fastest fall of input speed during a gear change, rpm/s. Shows countershaft brake strength. */
  brakeRate: number;
}
export const KPI_INFO: Record<keyof Kpis, { name: string; unit: string; digits: number; note: string }> = {
  distanceKm: { name: 'Distance', unit: 'km', digits: 2, note: 'Speed summed over time' },
  shifts: { name: 'Gear changes', unit: '', digits: 0, note: 'Counted from changes of gear' },
  outputTeq: { name: 'Equivalent output torque', unit: 'Nm', digits: 0, note: 'Damage-weighted average torque' },
  outputDamage: { name: 'Output shaft exposure', unit: '', digits: 2, note: 'Turns × torque to the power k' },
  clutchKJ: { name: 'Clutch slip energy', unit: 'kJ', digits: 0, note: 'Torque × speed difference' },
  peakTorque: { name: 'Peak output torque', unit: 'Nm', digits: 0, note: 'Single highest reading' },
  brakeRate: { name: 'Fastest input slow-down', unit: 'rpm/s', digits: 0, note: 'Countershaft brake strength, on upshifts' }
};

export interface Sampled {
  t: number[];
  torque: number[];
  engine: number[];
  input: number[];
  speed: number[];
  gear: number[];
  shifting: number[];
}

/** Take readings from the 200 Hz truth the way a logger would. Counters round to the usual CAN steps. */
export function sample(raw: RawLog, o: LoggerSettings, seed = 1): Sampled {
  const r = rng(seed);
  const step = Math.max(1, Math.round(RAW_HZ / o.hz));
  const out: Sampled = { t: [], torque: [], engine: [], input: [], speed: [], gear: [], shifting: [] };
  // Gaps of about 5 s each, spread so that the requested share of time is lost.
  const gapLen = 5 * RAW_HZ;
  const p = o.gaps / 100;
  let gapUntil = -1;
  const startChance = p > 0 && p < 1 ? (p * step) / ((1 - p) * gapLen) : 0;
  const round = (v: number, q: number) => Math.round(v / q) * q;
  for (let i = Math.floor(r.u() * step); i < raw.length; i += step) {
    if (i > gapUntil && r.u() < startChance) gapUntil = i + gapLen;
    if (i <= gapUntil) continue;
    const engine = round(raw.engine[i] + r.normal() * o.speedNoise, 0.125);
    out.t.push(i / RAW_HZ);
    out.torque.push(round(raw.torque[i] * (1 + o.torqueBias / 100), 1));
    out.engine.push(engine);
    out.input.push(o.engineSpeedFallback ? engine : round(raw.input[i] + r.normal() * o.speedNoise, 0.125));
    out.speed.push(raw.speed[i]);
    out.gear.push(raw.gear[i]);
    out.shifting.push(raw.shifting[i]);
  }
  return out;
}

export function kpis(s: Sampled, hz: number, k: number): Kpis {
  const dt = 1 / hz;
  let dist = 0;
  let shifts = 0;
  let damage = 0;
  let turns = 0;
  let slip = 0;
  let peak = 0;
  let rate = 0;
  let last = 0;
  for (let i = 0; i < s.t.length; i++) {
    dist += (s.speed[i] / 3600) * dt;
    const g = s.gear[i];
    const torque = Math.abs(s.torque[i]);
    if (g > 0) {
      if (last > 0 && g !== last) shifts++;
      last = g;
      const out = torque * RATIOS[g];
      const n = (s.input[i] / RATIOS[g] / 60) * dt;
      if (torque > 1) {
        damage += n * Math.pow(out / 10000, k);
        turns += n;
        // Differences inside the noise band are not slip.
        const d = Math.abs(s.engine[i] - s.input[i]);
        if (d > 12) slip += ((torque * d) / 9549.3) * dt;
      }
      peak = Math.max(peak, out);
    }
    if (i > 0 && s.shifting[i] && s.shifting[i - 1] && s.gear[i] === 0 && s.gear[i - 1] === 0 && s.t[i] - s.t[i - 1] < 1.5 * dt)
      rate = Math.max(rate, (s.input[i - 1] - s.input[i]) / dt);
  }
  return {
    distanceKm: dist,
    shifts,
    outputTeq: turns ? 10000 * Math.pow(damage / turns, 1 / k) : 0,
    outputDamage: damage,
    clutchKJ: slip,
    peakTorque: peak,
    brakeRate: rate
  };
}

export interface LoggerResult {
  truth: Kpis;
  logged: Kpis;
  window: { t: number[]; engine: number[]; input: number[]; lt: number[]; lInput: number[]; lEngine: number[]; from: number; to: number };
  /** Error of each KPI at each rate, with the other settings unchanged, %. */
  byRate: { hz: number; clutch: number; teq: number; brakeRate: number }[];
}

const PERFECT: LoggerSettings = { hz: RAW_HZ, torqueBias: 0, speedNoise: 0, gaps: 0, engineSpeedFallback: false };

export function runLogger(raw: RawLog, o: LoggerSettings, k: number): LoggerResult {
  const truth = kpis(sample(raw, PERFECT), RAW_HZ, k);
  const seen = sample(raw, o);
  const logged = kpis(seen, o.hz, k);
  // Show the first upshift with a clear speed gap.
  let at = 0;
  for (let i = 1; i < raw.length; i++) {
    if (raw.shifting[i] && !raw.shifting[i - 1] && raw.gear[i] >= 3) {
      at = i;
      break;
    }
  }
  const a = Math.max(0, at - 0.6 * RAW_HZ);
  const b = Math.min(raw.length - 1, at + 2.4 * RAW_HZ);
  const w = { t: [] as number[], engine: [] as number[], input: [] as number[], lt: [] as number[], lInput: [] as number[], lEngine: [] as number[], from: a / RAW_HZ, to: b / RAW_HZ };
  for (let i = a; i <= b; i += 2) {
    w.t.push(i / RAW_HZ);
    w.engine.push(raw.engine[i]);
    w.input.push(raw.input[i]);
  }
  seen.t.forEach((t, i) => {
    if (t >= w.from && t <= w.to) {
      w.lt.push(t);
      w.lInput.push(seen.input[i]);
      w.lEngine.push(seen.engine[i]);
    }
  });
  const err = (x: number, y: number) => (y ? (x / y - 1) * 100 : 0);
  const byRate = [1, 2, 5, 10, 20, 50, 100].map((hz) => {
    // Typical size of the error over several start offsets.
    const runs = [1, 2, 3, 4, 5, 6].map((seed) => kpis(sample(raw, { ...o, hz }, seed), hz, k));
    const typical = (f: (x: Kpis) => number, y: number) => runs.reduce((s, x) => s + Math.abs(err(f(x), y)), 0) / runs.length;
    return { hz, clutch: typical((x) => x.clutchKJ, truth.clutchKJ), teq: typical((x) => x.outputTeq, truth.outputTeq), brakeRate: typical((x) => x.brakeRate, truth.brakeRate) };
  });
  return { truth, logged, window: w, byRate };
}
