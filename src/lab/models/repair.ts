// Repair cost over the next year, from life estimates and prices the user enters.
import { mean, quantile, rng } from './stats';

export interface PartLife {
  name: string;
  /** Kilometres by which 63% of these parts have failed (Weibull scale). */
  lifeKm: number;
  /** Weibull shape: 1 = random, 3 or more = wear-out. */
  shape: number;
  /** Repair cost, with a clutch set at 100. */
  cost: number;
  /** Kilometres on this part now. */
  ageKm: number;
}
export interface RepairSettings {
  kmPerYear: number;
  parts: PartLife[];
}
export const DEFAULT_REPAIR: RepairSettings = {
  kmPerYear: 90000,
  parts: [
    { name: 'Clutch', lifeKm: 600000, shape: 3, cost: 100, ageKm: 450000 },
    { name: 'Actuator and air system', lifeKm: 700000, shape: 1.5, cost: 40, ageKm: 450000 },
    { name: 'Gearbox', lifeKm: 1600000, shape: 2.5, cost: 350, ageKm: 450000 }
  ]
};

export interface RepairResult {
  expected: number;
  anyRepair: number;
  p90: number;
  byPart: { name: string; chance: number; cost: number }[];
  hist: { from: number; share: number }[];
  binWidth: number;
  /** Expected cost for the same truck at other clutch ages. */
  byClutchAge: { km: number; expected: number }[];
}

/** Chance that a part that has reached `age` fails within the next `km`. */
export function chance(p: PartLife, age: number, km: number): number {
  return 1 - Math.exp(Math.pow(age / p.lifeKm, p.shape) - Math.pow((age + km) / p.lifeKm, p.shape));
}

export function runRepair(o: RepairSettings): RepairResult {
  const r = rng(77);
  const N = 20000;
  const costs: number[] = [];
  let any = 0;
  for (let n = 0; n < N; n++) {
    let c = 0;
    for (const p of o.parts) {
      let at = 0;
      let age = p.ageKm;
      for (let guard = 0; guard < 10; guard++) {
        // Life left, given that the part has already survived to its present age.
        const life = p.lifeKm * Math.pow(Math.pow(age / p.lifeKm, p.shape) - Math.log(1 - r.u()), 1 / p.shape) - age;
        at += life;
        if (at > o.kmPerYear) break;
        c += p.cost * r.logn(0.2);
        age = 0;
      }
    }
    if (c > 0) any++;
    costs.push(c);
  }
  const top = Math.max(100, quantile(costs, 0.995));
  const binWidth = Math.max(10, Math.ceil(top / 20 / 10) * 10);
  const hist = Array.from({ length: Math.ceil(top / binWidth) }, (_, i) => ({ from: i * binWidth, share: 0 }));
  for (const c of costs) if (c > 0) hist[Math.min(hist.length - 1, Math.floor(c / binWidth))].share += 1 / N;
  const byPart = o.parts.map((p) => {
    const q = chance(p, p.ageKm, o.kmPerYear);
    return { name: p.name, chance: q, cost: q * p.cost };
  });
  const clutch = o.parts[0];
  const others = byPart.slice(1).reduce((s, x) => s + x.cost, 0);
  return {
    expected: mean(costs),
    anyRepair: any / N,
    p90: quantile(costs, 0.9),
    byPart,
    hist,
    binWidth,
    byClutchAge: Array.from({ length: 21 }, (_, i) => ({ km: i * 50000, expected: others + chance(clutch, i * 50000, o.kmPerYear) * clutch.cost }))
  };
}
