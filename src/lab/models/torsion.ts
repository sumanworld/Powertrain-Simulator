// The driveline as a spring between the engine and the truck. Shafts wind up, so real torque swings
// above and below what engine torque alone suggests.
import { RATIOS } from '../../sim/physics';

export const SHAFT = {
  /** Stiffness seen at the wheels, Nm/rad. Gives about 1 Hz in 2nd gear, as measured on a Scania truck (Linköping thesis). */
  stiffness: 125000,
  finalDrive: 2.611,
  wheelRadius: 0.505,
  /** Engine and flywheel, then clutch disc and gearbox input, kg m². */
  engineInertia: 3.4,
  inputInertia: 0.45,
  /** Damping as a share of critical. Illustrative. */
  damping: 0.07
};

export type TorsionEvent = 'tipin' | 'launch' | 'judder';
export const TORSION_EVENTS: Record<TorsionEvent, { name: string; blurb: string }> = {
  tipin: { name: 'Pressing the accelerator', blurb: 'Engine torque rises while the clutch is closed' },
  launch: { name: 'Closing the clutch', blurb: 'The clutch grips while the engine turns faster than the gearbox' },
  judder: { name: 'Clutch judder', blurb: 'Grip rises as slip falls, which feeds the vibration' }
};
export interface TorsionSettings {
  event: TorsionEvent;
  gear: number;
  torque: number;
  /** Time for torque to rise, s. */
  ramp: number;
  massT: number;
}
export const DEFAULT_TORSION: TorsionSettings = { event: 'tipin', gear: 2, torque: 1500, ramp: 0.1, massT: 40 };

export interface TorsionResult {
  t: number[];
  /** Output shaft torque with shaft wind-up, kNm. */
  actual: number[];
  /** What engine or clutch torque multiplied by the gear ratio suggests, kNm. */
  estimate: number[];
  points: { t: number; v: number }[];
  hz: number;
  peak: number;
  steady: number;
  overshoot: number;
  cycles: number;
  /** Fatigue damage compared with the estimate. */
  damageRatio: number;
}

/** Rainflow counting (three-point method). Returns ranges, with leftovers as half cycles. */
export function rainflow(x: number[]): { range: number; count: number }[] {
  const tp: number[] = [];
  for (const v of x) {
    const n = tp.length;
    if (n >= 2 && (tp[n - 1] - tp[n - 2]) * (v - tp[n - 1]) >= 0) tp[n - 1] = v;
    else if (n === 0 || v !== tp[n - 1]) tp.push(v);
  }
  const out: { range: number; count: number }[] = [];
  const st: number[] = [];
  for (const v of tp) {
    st.push(v);
    while (st.length >= 3) {
      const a = Math.abs(st[st.length - 1] - st[st.length - 2]);
      const b = Math.abs(st[st.length - 2] - st[st.length - 3]);
      if (a < b) break;
      if (st.length === 3) {
        out.push({ range: b, count: 0.5 });
        st.shift();
      } else {
        out.push({ range: b, count: 1 });
        st.splice(st.length - 3, 2);
      }
    }
  }
  for (let i = 1; i < st.length; i++) out.push({ range: Math.abs(st[i] - st[i - 1]), count: 0.5 });
  return out;
}

export function runTorsion(o: TorsionSettings, k: number): TorsionResult {
  const S = SHAFT;
  const i = RATIOS[o.gear] * S.finalDrive;
  const Jv = o.massT * 1000 * S.wheelRadius ** 2;
  const locked0 = o.event === 'tipin';
  const Jtotal = (S.engineInertia + S.inputInertia) * i * i;
  const w = Math.sqrt(S.stiffness * (1 / Jtotal + 1 / Jv));
  const c = (2 * S.damping * S.stiffness) / w;
  const dt = 0.0005;
  let we = locked0 ? 80 : 95;
  let wi = locked0 ? 80 : 20;
  let wv = wi / i;
  let twist = 0;
  let locked = locked0;
  const t: number[] = [];
  const actual: number[] = [];
  const estimate: number[] = [];
  const points: TorsionResult['points'] = [];
  const full: number[] = [];
  const fullEst: number[] = [];
  const seconds = 6;
  const N = Math.round(seconds / dt);
  for (let n = 0; n < N; n++) {
    const time = n * dt;
    const command = o.torque * Math.min(1, Math.max(0, time - 0.5) / Math.max(0.01, o.ramp));
    const shaft = S.stiffness * twist + c * (wi / i - wv);
    let through: number;
    if (locked) {
      const a = (command - shaft / i) / (S.engineInertia + S.inputInertia);
      through = command - S.engineInertia * a;
      we += a * dt;
      wi = we;
    } else {
      const slip = we - wi;
      // Judder: friction falls as slip speed rises.
      const grip = o.event === 'judder' ? 1.18 - 0.0045 * Math.min(80, Math.abs(slip)) : 1;
      through = command * grip * Math.sign(slip || 1);
      // The engine holds its speed with matching torque until the clutch grips.
      we += ((o.torque * 0.8 - through) / S.engineInertia) * dt * (o.event === 'judder' ? 0.15 : 1);
      wi += ((through - shaft / i) / S.inputInertia) * dt;
      if ((we - wi) * slip <= 0) {
        locked = true;
        we = wi;
      }
    }
    twist += (wi / i - wv) * dt;
    wv += (shaft / Jv) * dt;
    const out = shaft / S.finalDrive / 1000;
    // An engine-based estimate removes the torque that only spins up the engine and truck together.
    const share = Jv / (Jv + (locked ? S.engineInertia + S.inputInertia : S.inputInertia) * i * i);
    const est = ((locked ? command : through) * RATIOS[o.gear] * share) / 1000;
    full.push(out);
    fullEst.push(est);
    if (n % 20 === 0) {
      t.push(time);
      actual.push(out);
      estimate.push(est);
    }
    if (n % 200 === 60) points.push({ t: time, v: out });
  }
  const steady = fullEst[N - 1];
  const peak = Math.max(...actual);
  const damage = (x: number[]) => rainflow([...x, 0]).reduce((s, r) => s + r.count * Math.pow(r.range, k), 0);
  const d = full.filter((_, n) => n % 4 === 0);
  const cycles = rainflow([...d, 0]).filter((r) => r.range > 0.1 * peak).reduce((s, r) => s + r.count, 0);
  return { t, actual, estimate, points, hz: w / 2 / Math.PI, peak, steady, overshoot: peak / Math.max(...estimate) - 1, cycles, damageRatio: damage(d) / damage(fullEst.filter((_, n) => n % 4 === 0)) };
}
