// Clutch temperature and lining wear over a route, then extended to the end of the lining's life.
// Two temperatures: a light disc surface that heats in seconds and a heavy body that heats in many
// minutes (Myklebust & Eriksson, VPPC 2012: 81 kg of iron, time constants about 50 times apart).
import { RouteResult } from './run';

export const CLUTCH = {
  /** 81 kg of cast iron × 0.5 kJ/(kg K). */
  bodyKJperK: 40,
  discKJperK: 2,
  /** Disc-to-body heat flow, kW/K: gives the disc a 16 s time constant, 1/50 of the body's 800 s. */
  discToBody: 0.125,
  bodyToAir: 0.05,
  ambient: 70,
  /** Lining that may wear away, both faces together, mm. */
  liningMm: 4,
  /** Wear up to 100 °C, mm per GJ of slip energy. Set so that City delivery lasts about 105,000 km. */
  mmPerGJ: 1.37,
  /** Wear doubles for each step of this many °C above 100. */
  doubleEvery: 100,
  /** Release-actuator travel per mm of lining wear. */
  lever: 8.8
};

export interface ClutchLifeSettings {
  /** Kilometres already on this lining. */
  odometerKm: number;
  /** How uncertain the wear rate is, % (one standard deviation). */
  uncertainty: number;
}

export interface ClutchLifeResult {
  lifeKm: number;
  lifeLowKm: number;
  lifeHighKm: number;
  wearPer1000Km: number;
  usedShare: number;
  leftKm: number;
  /** Position change of the release actuator so far, mm. */
  actuatorMm: number;
  peakDisc: number;
  peakBody: number;
  kjPerKm: number;
  kjPerLaunch: number;
  heatShare: number;
  temps: { min: number; disc: number; body: number }[];
}

export function runClutchLife(route: RouteResult, o: ClutchLifeSettings): ClutchLifeResult {
  const C = CLUTCH;
  let disc = C.ambient;
  let body = C.ambient;
  let wearHot = 0;
  let wearCold = 0;
  let peakDisc = 0;
  let peakBody = 0;
  const temps: ClutchLifeResult['temps'] = [];
  const slip = route.perSecond.slipKJ;
  // First pass warms the clutch up, second pass is counted.
  const every = Math.max(1, Math.ceil(slip.length / 500));
  let top = 0;
  for (let pass = 0; pass < 3; pass++) {
    slip.forEach((kJ, i) => {
      const flow = C.discToBody * (disc - body);
      disc += (kJ - flow) / C.discKJperK;
      body += (flow - C.bodyToAir * (body - C.ambient)) / C.bodyKJperK;
      if (pass < 2) return;
      wearHot += (kJ / 1e6) * C.mmPerGJ * Math.pow(2, Math.max(0, disc - 100) / C.doubleEvery);
      wearCold += (kJ / 1e6) * C.mmPerGJ;
      peakDisc = Math.max(peakDisc, disc);
      peakBody = Math.max(peakBody, body);
      top = Math.max(top, disc);
      if (i % every === every - 1) {
        temps.push({ min: i / 60, disc: top, body });
        top = 0;
      }
    });
  }
  const mmPerKm = wearHot / route.km;
  const life = mmPerKm > 0 ? C.liningMm / mmPerKm : Infinity;
  const z = Math.exp((1.645 * o.uncertainty) / 100);
  return {
    lifeKm: life,
    lifeLowKm: life / z,
    lifeHighKm: life * z,
    wearPer1000Km: mmPerKm * 1000,
    usedShare: o.odometerKm / life,
    leftKm: Math.max(0, life - o.odometerKm),
    actuatorMm: Math.min(C.liningMm, mmPerKm * o.odometerKm) * C.lever,
    peakDisc,
    peakBody,
    kjPerKm: route.clutchKJ / route.km,
    kjPerLaunch: route.launches ? route.clutchKJ / route.launches : 0,
    heatShare: wearHot > 0 ? 1 - wearCold / wearHot : 0,
    temps
  };
}
