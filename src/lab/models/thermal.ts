// Gearbox oil temperature from a one-mass heat balance.
import { RouteResult } from './run';

export const GEARBOX = {
  /** 10 l of oil plus 235 kg of aluminium and steel, kJ/K. Estimated from the published weights. */
  heatCapacity: 155,
  /** Housing to air: standing still, and extra per km/h, kW/K. Illustrative. */
  coolStill: 0.03,
  coolPerKmh: 0.0006,
  /** Oil churning, kW at 1,000 rpm, growing with speed squared. Illustrative. */
  churn: 1.2,
  /** Share of retarder heat that reaches the gearbox oil. Illustrative. */
  retarderShare: 0.06,
  /** Oil-to-coolant cooler, kW/K. It only takes heat out above the coolant temperature. Illustrative. */
  cooler: 0.2,
  coolant: 88,
  threshold: 80
};

export interface ThermalSettings {
  ambient: number;
  hours: number;
  /** Oil cooler performance, %. 100 = clean and working, 0 = not fitted or blocked. */
  cooling: number;
}

export interface ThermalRun {
  ambient: number;
  points: { h: number; oil: number }[];
  hoursOver: number;
  agedHours: number;
  peak: number;
  /** Average heat into the oil, kW. */
  heat: { gears: number; churn: number; retarder: number };
}

export function runThermal(route: RouteResult, o: ThermalSettings): ThermalRun {
  const G = GEARBOX;
  const p = route.perSecond;
  const n = p.speedKmh.length;
  let oil = o.ambient;
  let over = 0;
  let aged = 0;
  let peak = oil;
  const heat = { gears: 0, churn: 0, retarder: 0 };
  const points: ThermalRun['points'] = [{ h: 0, oil }];
  const total = Math.round(o.hours * 3600);
  const every = Math.max(1, Math.round(total / 400));
  for (let s = 0; s < total; s++) {
    const i = s % n;
    const churn = G.churn * Math.pow(p.inputRpm[i] / 1000, 2);
    const ret = p.retarderKW[i] * G.retarderShare;
    const toAir = (G.coolStill + G.coolPerKmh * p.speedKmh[i]) * (oil - o.ambient);
    const toCoolant = ((G.cooler * o.cooling) / 100) * Math.max(0, oil - G.coolant);
    oil += (p.gearLossKW[i] + churn + ret - toAir - toCoolant) / G.heatCapacity;
    heat.gears += p.gearLossKW[i] / total;
    heat.churn += churn / total;
    heat.retarder += ret / total;
    if (oil > G.threshold) over += 1 / 3600;
    aged += Math.pow(2, (oil - 80) / 10) / 3600;
    peak = Math.max(peak, oil);
    if (s % every === every - 1) points.push({ h: (s + 1) / 3600, oil });
  }
  return { ambient: o.ambient, points, hoursOver: over, agedHours: aged, peak, heat };
}
