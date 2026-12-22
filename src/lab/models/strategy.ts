// Runs one route with every combination of drive program, accelerator and launch gear.
import { RouteSettings } from './route';
import { PartId, loadPerKm, runRoute } from './run';

export interface StrategyPoint {
  program: 'eco' | 'standard' | 'power';
  accelerator: number;
  launchGear: 0 | 1 | 2;
  finished: boolean;
  fuel: number;
  minutes: number;
  load: Record<PartId, number>;
}
export const PROGRAMS = ['eco', 'standard', 'power'] as const;
export const PROGRAM_NAMES = { eco: 'Eco', standard: 'Standard', power: 'Power' };
const ACCELERATORS = [0.6, 0.8, 1];
const LAUNCH = [0, 1, 2] as const;

export function runStrategy(route: RouteSettings, k: number, progress: (share: number) => void): StrategyPoint[] {
  // One climb and one descent are enough to compare the options, and finish much sooner.
  const r = { ...route, km: Math.min(route.km, Math.max(3, 2 * route.hillKm)) };
  const out: StrategyPoint[] = [];
  const total = PROGRAMS.length * ACCELERATORS.length * LAUNCH.length;
  for (const program of PROGRAMS)
    for (const accelerator of ACCELERATORS)
      for (const launchGear of LAUNCH) {
        const x = runRoute(r, { driver: { program, accelerator, launchGear } });
        out.push({
          program,
          accelerator,
          launchGear,
          finished: x.finished,
          fuel: x.fuelL100,
          minutes: x.hours * 60 * (route.km / r.km),
          load: { output: loadPerKm(x, 'output', k), gears: loadPerKm(x, 'gears', k), range: loadPerKm(x, 'range', k), clutch: loadPerKm(x, 'clutch', k), brake: loadPerKm(x, 'brake', k) }
        });
        progress(out.length / total);
      }
  return out;
}

/** Options that no other option beats on both fuel and load. */
export function pareto(points: StrategyPoint[], part: PartId): StrategyPoint[] {
  return points
    .filter((p) => p.finished && !points.some((q) => q.finished && q.fuel <= p.fuel && q.load[part] <= p.load[part] && (q.fuel < p.fuel || q.load[part] < p.load[part])))
    .sort((a, b) => a.fuel - b.fuel);
}
