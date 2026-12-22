// Runs every simulation off the main thread, so sliders stay smooth.
import { runClutchLife } from './models/clutchLife';
import { runFaults } from './models/faults';
import { DutyRates, runFleet } from './models/fleet';
import { runLogger } from './models/logger';
import { ROUTES, ROUTE_IDS, RouteSettings } from './models/route';
import { RouteResult, RunOptions, loadPerKm, runRoute } from './models/run';
import { runRepair } from './models/repair';
import { runStrategy } from './models/strategy';
import { runThermal } from './models/thermal';
import { runTorsion } from './models/torsion';
import type { SimArgs, SimKind, SimResults } from './useSim';

const cache = new Map<string, RouteResult>();
function route(settings: RouteSettings, o: RunOptions = {}): RouteResult {
  const key = JSON.stringify([settings, o]);
  const hit = cache.get(key);
  if (hit) return hit;
  const r = runRoute(settings, o);
  // Raw logs are large; keep only the newest one.
  if (o.raw) for (const [k, v] of cache) if (v.raw) cache.delete(k);
  if (cache.size > 16) cache.delete(cache.keys().next().value!);
  cache.set(key, r);
  return r;
}
let rates: DutyRates[] | null = null;

const run: { [K in SimKind]: (a: SimArgs[K], progress: (share: number) => void) => SimResults[K] } = {
  duty: (a) => ({ a: route(a.a, { driver: a.driver }), b: route(a.b, { driver: a.driver }) }),
  logger: (a) => runLogger(route(a.route, { raw: true, rawSeconds: 900 }).raw!, a.logger, a.k),
  fleet: (a, progress) => {
    if (!rates) {
      const out: DutyRates[] = [];
      for (const id of ROUTE_IDS) {
        const [calm, hard] = [0.55, 1].map((accelerator, i) => {
          const r = route(ROUTES[id].settings, { driver: { accelerator } });
          progress((out.length * 2 + i + 1) / (ROUTE_IDS.length * 2));
          return r;
        });
        out.push({ clutch: [loadPerKm(calm, 'clutch', 5), loadPerKm(hard, 'clutch', 5)], torque: [loadPerKm(calm, 'output', 5), loadPerKm(hard, 'output', 5)] });
      }
      rates = out;
    }
    return runFleet(a, rates);
  },
  clutch: (a) => {
    const r = route(a.route, { driver: { accelerator: a.accelerator, launchGear: a.launchGear } });
    return { ...runClutchLife(r, a.life), problem: r.problem };
  },
  fault: (a) => runFaults(a),
  thermal: (a) => {
    const r = route(a.route);
    return a.ambients.map((ambient) => runThermal(r, { ambient, hours: a.hours, cooling: a.cooling }));
  },
  strategy: (a, progress) => runStrategy(a.route, a.k, progress),
  torsion: (a) => runTorsion(a.torsion, a.k),
  repair: (a) => runRepair(a)
};

self.onmessage = (e: MessageEvent<{ id: number; kind: SimKind; args: never }>) => {
  const { id, kind, args } = e.data;
  try {
    const data = (run[kind] as (a: never, p: (s: number) => void) => unknown)(args, (progress) => self.postMessage({ id, progress }));
    self.postMessage({ id, data });
  } catch (err) {
    self.postMessage({ id, error: err instanceof Error ? err.message : String(err) });
  }
};
