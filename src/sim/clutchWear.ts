// Clutch heat and duty monitor for the drive simulation.
//
// Research basis (963 transmission report): the dry clutch, not the gearbox,
// is the main wear item, and heat from slip is the main wear driver. Low-speed
// manoeuvring, shunting, hill starts and heavy loads all add slip. Overheating
// can end a clutch with little warning.
//
// This module turns the simulator's slip power into per-event slip energy, an
// illustrative friction-surface temperature and a per-drive duty summary.
// The thermal constants are teaching values, not calibrated Mercedes data.

export const CLUTCH_THERMAL = {
  /** Effective heat capacity of the friction surfaces, kJ/K (illustrative). */
  capacity: 2.5,
  /** Heat rejection at standstill, kW/K, plus extra per km/h of road speed. */
  coolBase: 0.03,
  coolPerKmh: 0.002,
  /** Bell-housing ambient, °C. */
  ambient: 70,
  /** Visual bands only. */
  warm: 150,
  hot: 220
};

export type ClutchEventKind = 'launch' | 'shift';

export interface ClutchEvent {
  id: number;
  kind: ClutchEventKind;
  label: string;
  energyKJ: number;
  durationS: number;
  peakTempC: number;
  massT: number;
  gradePct: number;
  /** Wall-clock-free simulation time at which the event ended. */
  endedAt: number;
}

export interface DutySummary {
  distanceKm: number;
  driveTimeS: number;
  avgSpeedKmh: number;
  launches: number;
  launchesPer100Km: number;
  shifts: number;
  rangeChanges: number;
  clutchEnergyKJ: number;
  clutchEnergyPerKmKJ: number;
  lowSpeedShare: number;
}

export interface MonitorInput {
  dt: number;
  time: number;
  slipKw: number;
  speedMs: number;
  gear: number;
  shifting: boolean;
  shiftFrom?: number;
  shiftTo?: number;
  launched: boolean;
  massKg: number;
  gradePct: number;
}

interface OpenEvent {
  kind: ClutchEventKind;
  label: string;
  energy: number;
  t0: number;
  peak: number;
  massKg: number;
  gradePct: number;
}

export class ClutchMonitor {
  tempC = CLUTCH_THERMAL.ambient;
  peakTempC = CLUTCH_THERMAL.ambient;
  events: ClutchEvent[] = [];
  private open: OpenEvent | null = null;
  private nextId = 1;
  // Duty accumulators
  distanceM = 0;
  driveTimeS = 0;
  lowSpeedTimeS = 0;
  launches = 0;
  shifts = 0;
  rangeChanges = 0;
  energyKJ = 0;

  clear() {
    Object.assign(this, new ClutchMonitor());
  }

  update(i: MonitorInput) {
    const kmh = i.speedMs * 3.6;
    const T = CLUTCH_THERMAL;
    const cooling = (T.coolBase + T.coolPerKmh * kmh) * (this.tempC - T.ambient);
    this.tempC += ((Math.max(0, i.slipKw) - cooling) * i.dt) / T.capacity;
    this.peakTempC = Math.max(this.peakTempC, this.tempC);
    this.energyKJ += Math.max(0, i.slipKw) * i.dt;

    // Duty: count time only while the truck is moving or being launched.
    if (i.speedMs > 0.05 || i.slipKw > 0.5) {
      this.driveTimeS += i.dt;
      this.distanceM += i.speedMs * i.dt;
      if (kmh < 15) this.lowSpeedTimeS += i.dt;
    }

    // Event tracking
    if (i.shifting) {
      if (!this.open || this.open.kind !== 'shift') {
        this.close(i);
        this.open = { kind: 'shift', label: `Shift ${i.shiftFrom} → ${i.shiftTo}`, energy: 0, t0: i.time, peak: this.tempC, massKg: i.massKg, gradePct: i.gradePct };
        this.shifts++;
        if (i.shiftFrom !== undefined && i.shiftTo !== undefined && i.shiftFrom > 0 && i.shiftTo > 0 && (i.shiftFrom <= 6) !== (i.shiftTo <= 6)) {
          this.rangeChanges++;
        }
      }
    } else if (this.open?.kind === 'shift') {
      this.close(i);
    }

    if (!i.shifting && !this.open && !i.launched && i.speedMs < 0.3 && i.slipKw > 0.5) {
      this.open = { kind: 'launch', label: `Start in gear ${i.gear}`, energy: 0, t0: i.time, peak: this.tempC, massKg: i.massKg, gradePct: i.gradePct };
      this.launches++;
    }
    if (this.open?.kind === 'launch' && (i.launched || (i.speedMs < 0.02 && i.slipKw < 0.1 && i.time - this.open.t0 > 0.5))) {
      this.close(i);
    }

    if (this.open) {
      this.open.energy += Math.max(0, i.slipKw) * i.dt;
      this.open.peak = Math.max(this.open.peak, this.tempC);
    }
  }

  private close(i: MonitorInput) {
    const o = this.open;
    if (!o) return;
    this.open = null;
    // Ignore launches that never really slipped (e.g. a cancelled start).
    if (o.kind === 'launch' && o.energy < 1) {
      this.launches = Math.max(0, this.launches - 1);
      return;
    }
    this.events.unshift({
      id: this.nextId++,
      kind: o.kind,
      label: o.label,
      energyKJ: o.energy,
      durationS: i.time - o.t0,
      peakTempC: o.peak,
      massT: o.massKg / 1000,
      gradePct: o.gradePct,
      endedAt: i.time
    });
    this.events = this.events.slice(0, 40);
  }

  /** Drop the event in progress (e.g. when a new scenario resets simulation time). Completed events are kept. */
  abortOpen() {
    if (this.open?.kind === 'launch') this.launches = Math.max(0, this.launches - 1);
    if (this.open?.kind === 'shift') this.shifts = Math.max(0, this.shifts - 1);
    this.open = null;
  }

  /** Energy of the event in progress, if any, for live display. */
  get live(): { kind: ClutchEventKind; label: string; energyKJ: number } | null {
    return this.open ? { kind: this.open.kind, label: this.open.label, energyKJ: this.open.energy } : null;
  }

  summary(): DutySummary {
    const km = this.distanceM / 1000;
    return {
      distanceKm: km,
      driveTimeS: this.driveTimeS,
      avgSpeedKmh: this.driveTimeS > 0 ? km / (this.driveTimeS / 3600) : 0,
      launches: this.launches,
      launchesPer100Km: km > 0.05 ? (this.launches / km) * 100 : 0,
      shifts: this.shifts,
      rangeChanges: this.rangeChanges,
      clutchEnergyKJ: this.energyKJ,
      clutchEnergyPerKmKJ: km > 0.05 ? this.energyKJ / km : 0,
      lowSpeedShare: this.driveTimeS > 0 ? this.lowSpeedTimeS / this.driveTimeS : 0
    };
  }
}
