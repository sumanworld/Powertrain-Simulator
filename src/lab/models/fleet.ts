// A made-up fleet whose true clutch wear is known, used to test whether a score finds it.
import { mean, quantile, rng, spearman } from './stats';

export type ScoreId = 'mileage' | 'clutch' | 'torque' | 'blend';
export const SCORES: Record<ScoreId, { name: string; blurb: string }> = {
  mileage: { name: 'Mileage only', blurb: 'Kilometres driven' },
  clutch: { name: 'Clutch energy', blurb: 'Matches the part that wears' },
  torque: { name: 'Output torque exposure', blurb: 'A gear-load measure used for the clutch' },
  blend: { name: 'Equal blend', blurb: 'Average rank of all three' }
};
export const SCORE_IDS = Object.keys(SCORES) as ScoreId[];

export interface FleetSettings {
  trucks: number;
  /** All trucks on similar routes, or a mix of the four duties. */
  mixed: boolean;
  years: number;
  /** Random error in the measured KPI, % (one standard deviation). */
  error: number;
  /** Share of trucks whose first years were never recorded, %. */
  missing: number;
  /** Fill unrecorded years from the truck's own later usage. */
  fill: boolean;
}
export const DEFAULT_FLEET: FleetSettings = { trucks: 100, mixed: false, years: 5, error: 20, missing: 0, fill: true };

/** Per-km loads measured on the four preset routes: [calm driver, hard driver]. */
export interface DutyRates {
  clutch: [number, number];
  torque: [number, number];
}

const KM_PER_YEAR = [120000, 90000, 45000, 50000];
const MIX = [0.4, 0.3, 0.15, 0.15];
/** Spread between trucks on the same kind of route, and between clutches. Assumed. */
const ROUTE_SPREAD = 0.35;
const KM_SPREAD = 0.2;
const LIFE_SHAPE = 3;

export interface Truck {
  duty: number;
  km: number;
  /** True share of clutch life used. Can pass 1. */
  used: number;
  failed: boolean;
  score: Record<ScoreId, number>;
}

function oneFleet(o: FleetSettings, rates: DutyRates[], r: ReturnType<typeof rng>): { trucks: Truck[]; events: number; c: Record<ScoreId, number> } {
  const N = o.trucks;
  const duty: number[] = [];
  const kmYear: number[] = [];
  const kjKm: number[] = [];
  const tqKm: number[] = [];
  for (let i = 0; i < N; i++) {
    let d = 1;
    if (o.mixed) {
      let u = r.u();
      d = 0;
      while (d < 3 && u > MIX[d]) u -= MIX[d++];
    }
    const style = r.u();
    duty.push(d);
    kmYear.push(KM_PER_YEAR[d] * r.logn(KM_SPREAD));
    kjKm.push((rates[d].clutch[0] * (1 - style) + rates[d].clutch[1] * style) * r.logn(ROUTE_SPREAD));
    tqKm.push((rates[d].torque[0] * (1 - style) + rates[d].torque[1] * style) * r.logn(ROUTE_SPREAD));
  }
  // Life scale chosen so that roughly a quarter of the clutches are replaced within the period.
  const perYear = kmYear.map((k, i) => k * kjKm[i]);
  const scale = quantile(perYear, 0.6) * o.years * 1.45;
  const life: number[] = [];
  const time: number[] = [];
  const failed: boolean[] = [];
  const score: Record<ScoreId, number[]> = { mileage: [], clutch: [], torque: [], blend: [] };
  for (let i = 0; i < N; i++) {
    const L = scale * r.weibull(LIFE_SHAPE);
    life.push(L);
    const t = L / perYear[i];
    failed.push(t <= o.years);
    time.push(Math.min(t, o.years));
    const lost = r.u() < o.missing / 100 ? 0.2 + 0.5 * r.u() : 0;
    const seen = o.fill ? 1 : 1 - lost;
    // Filled years carry extra error, because usage then is a guess.
    const extra = o.fill && lost ? r.logn(0.3 * lost) : 1;
    const e = o.error / 100;
    score.mileage.push(kmYear[i]);
    score.clutch.push(perYear[i] * seen * extra * r.logn(e));
    score.torque.push(kmYear[i] * tqKm[i] * seen * extra * r.logn(e));
  }
  const rank = (a: number[]) => {
    const order = a.map((_, i) => i).sort((x, y) => a[x] - a[y]);
    const out = new Array(N);
    order.forEach((i, k) => (out[i] = k));
    return out;
  };
  const rk = [rank(score.mileage), rank(score.clutch), rank(score.torque)];
  for (let i = 0; i < N; i++) score.blend.push((rk[0][i] + rk[1][i] + rk[2][i]) / 3);

  // Concordance: of all pairs where we know which clutch wore out first, how often did the score say so?
  const c = {} as Record<ScoreId, number>;
  for (const id of SCORE_IDS) {
    const s = score[id];
    let good = 0;
    let pairs = 0;
    for (let i = 0; i < N; i++) {
      if (!failed[i]) continue;
      for (let j = 0; j < N; j++) {
        if (time[i] < time[j]) {
          pairs++;
          good += s[i] > s[j] ? 1 : s[i] === s[j] ? 0.5 : 0;
        }
      }
    }
    c[id] = pairs ? good / pairs : 0.5;
  }
  const trucks = duty.map((d, i) => ({
    duty: d,
    km: kmYear[i] * o.years,
    used: (perYear[i] * o.years) / life[i],
    failed: failed[i],
    score: { mileage: kmYear[i] * o.years, clutch: score.clutch[i], torque: score.torque[i], blend: score.blend[i] }
  }));
  return { trucks, events: failed.filter(Boolean).length, c };
}

export interface FleetResult {
  trucks: Truck[];
  /** Mean over many repeats of the same fleet. */
  accuracy: Record<ScoreId, { mean: number; lo: number; hi: number; beatsMileage: number }>;
  events: number;
  /** Rank agreement between score and true wear in the example fleet. */
  agreement: Record<ScoreId, number>;
  /** Of the 10% most worn clutches, the share that the score also puts in its top 10%. */
  topFound: Record<ScoreId, number>;
  repeats: number;
  bySize: { trucks: number; win: number; events: number }[];
}

export function runFleet(o: FleetSettings, rates: DutyRates[]): FleetResult {
  const r = rng(2026);
  const repeats = Math.max(40, Math.min(300, Math.round(20000 / o.trucks)));
  const sims = Array.from({ length: repeats }, () => oneFleet(o, rates, r));
  const accuracy = {} as FleetResult['accuracy'];
  const agreement = {} as FleetResult['agreement'];
  const topFound = {} as FleetResult['topFound'];
  for (const id of SCORE_IDS) {
    const c = sims.map((s) => s.c[id]);
    accuracy[id] = {
      mean: mean(c),
      lo: quantile(c, 0.05),
      hi: quantile(c, 0.95),
      beatsMileage: mean(sims.map((s) => (s.c[id] > s.c.mileage ? 1 : 0)))
    };
    agreement[id] = mean(sims.map((s) => spearman(s.trucks.map((t) => t.used), s.trucks.map((t) => t.score[id]))));
    const n = Math.max(1, Math.round(o.trucks * 0.1));
    topFound[id] = mean(
      sims.map((s) => {
        const byScore = [...s.trucks].sort((a, b) => b.score[id] - a.score[id]).slice(0, n);
        const worn = new Set([...s.trucks].sort((a, b) => b.used - a.used).slice(0, n));
        return byScore.filter((t) => worn.has(t)).length / n;
      })
    );
  }
  const bySize = [15, 25, 50, 100, 200, 400].map((trucks) => {
    const runs = Array.from({ length: trucks > 150 ? 60 : 200 }, () => oneFleet({ ...o, trucks }, rates, r)).filter((x) => x.events > 1);
    return { trucks, win: mean(runs.map((x) => (x.c.clutch > x.c.mileage ? 1 : 0))), events: mean(runs.map((x) => x.events)) };
  });
  return { trucks: sims[0].trucks, accuracy, events: mean(sims.map((s) => s.events)), agreement, topFound, repeats, bySize };
}
