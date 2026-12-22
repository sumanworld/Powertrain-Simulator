// Routes for the Analysis lab. A route is a repeatable list of short segments built from
// a few plain settings, so any preset can be adjusted and still give the same road each time.

export interface RouteSettings {
  /** Trip length, km. */
  km: number;
  /** Steepest regular gradient, %. */
  hill: number;
  /** Length of one climb or descent, km. */
  hillKm: number;
  /** Distance between full stops, km. */
  stopKm: number;
  /** Speed limit, km/h. */
  speed: number;
  /** Combination mass, t. */
  massT: number;
  /** Mass on descents, t. Same as massT unless the truck returns empty. */
  massDownT: number;
}

export interface Segment {
  lengthM: number;
  gradePct: number;
  speedKmh: number;
  massKg: number;
  stop: boolean;
}

export type RouteId = 'highway' | 'hilly' | 'urban' | 'mine';

export const ROUTES: Record<RouteId, { name: string; blurb: string; settings: RouteSettings }> = {
  highway: {
    name: 'Highway',
    blurb: 'Long distance, gentle hills, almost no stops',
    settings: { km: 20, hill: 1.5, hillKm: 2, stopKm: 20, speed: 80, massT: 40, massDownT: 40 }
  },
  hilly: {
    name: 'Hilly regional',
    blurb: 'Loaded truck on steady climbs and descents',
    settings: { km: 20, hill: 4, hillKm: 2.5, stopKm: 10, speed: 60, massT: 40, massDownT: 40 }
  },
  urban: {
    name: 'City delivery',
    blurb: 'Light load, a stop every 600 m',
    settings: { km: 12, hill: 0.8, hillKm: 0.6, stopKm: 0.6, speed: 45, massT: 18, massDownT: 18 }
  },
  mine: {
    name: 'Mine haul',
    blurb: 'Loaded up steep ramps, empty on the way down',
    settings: { km: 12, hill: 8, hillKm: 3, stopKm: 1, speed: 35, massT: 40, massDownT: 15 }
  }
};
export const ROUTE_IDS = Object.keys(ROUTES) as RouteId[];

function random(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}

/** Climbs and descents alternate; each is split into short pieces that vary around the set gradient. */
export function buildRoute(r: RouteSettings): Segment[] {
  const rnd = random(4711);
  const out: Segment[] = [];
  const total = r.km * 1000;
  const piece = Math.max(100, Math.min(500, (r.stopKm * 1000) / 2));
  let at = 0;
  let nextStop = r.stopKm * 1000;
  while (at < total - 1) {
    const lengthM = Math.min(piece, total - at, Math.max(50, nextStop - at));
    const up = Math.floor(at / (r.hillKm * 1000)) % 2 === 0;
    const gradePct = (up ? 1 : -1) * r.hill * (0.6 + 0.4 * rnd());
    at += lengthM;
    const stop = at >= nextStop - 1 || at >= total - 1;
    if (stop) nextStop += r.stopKm * 1000;
    out.push({ lengthM, gradePct, speedKmh: r.speed, massKg: (up ? r.massT : r.massDownT) * 1000, stop });
  }
  return out;
}

export interface ProfilePoint {
  km: number;
  m: number;
}
export function elevation(r: RouteSettings): ProfilePoint[] {
  let km = 0;
  let m = 0;
  const pts = [{ km, m }];
  for (const s of buildRoute(r)) {
    km += s.lengthM / 1000;
    m += (s.lengthM * s.gradePct) / 100;
    pts.push({ km, m });
  }
  return pts;
}
