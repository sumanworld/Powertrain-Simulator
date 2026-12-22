import { ActuationCounters, emptyCounters, countShift } from './gearbox';
import { ClutchMonitor } from './clutchWear';

export const RATIOS = [0, 14.930, 11.673, 9.024, 7.056, 5.628, 4.400, 3.393, 2.653, 2.051, 1.604, 1.279, 1];
export const MODEL = { finalDrive: 2.611, radius: 0.505, efficiency: 0.9 };

// OM 471 Torque curve with optional Top Torque (+200 Nm in gears 7–12)
export function fullTorque(r: number, topTorqueActive = false): number {
  const peak = topTorqueActive ? 2400 : 2200;
  const p: [number, number][] = [
    [600, 850],
    [800, 1550],
    [1000, peak],
    [1100, peak],
    [1300, peak],
    [1600, (330 * 9549.296586) / 1600],
    [2000, 1300]
  ];
  for (let i = 1; i < p.length; i++) {
    if (r <= p[i][0]) {
      return p[i - 1][1] + ((p[i][1] - p[i - 1][1]) * (r - p[i - 1][0])) / (p[i][0] - p[i - 1][0]);
    }
  }
  return 1300;
}

// Calculate Brake Specific Fuel Consumption (g/kWh) and fuel rates based on OM 471 empirical data
export function calculateBsfcAndFuel(rpm: number, netTorqueNm: number, speedKmh: number): { bsfc: number; fuelLph: number; fuelL100km: number } {
  if (rpm <= 0 || netTorqueNm <= 0) {
    // Engine idling
    const idleLph = 1.6;
    const speed = Math.abs(speedKmh);
    const l100km = speed > 5 ? (idleLph / speed) * 100 : 99.9;
    return { bsfc: 0, fuelLph: idleLph, fuelL100km: Math.min(99.9, l100km) };
  }

  const pKw = (netTorqueNm * rpm) / 9549.296586;
  if (pKw <= 1) {
    const idleLph = 1.8;
    const speed = Math.abs(speedKmh);
    return { bsfc: 0, fuelLph: idleLph, fuelL100km: speed > 5 ? (idleLph / speed) * 100 : 99.9 };
  }

  // Sweet spot for OM 471: 1,000–1,250 RPM and 1,400–2,000 Nm gives ~183–188 g/kWh
  const rpmFactor = Math.pow((rpm - 1150) / 700, 2);
  const loadRatio = limit(netTorqueNm / fullTorque(rpm), 0.1, 1);
  const loadFactor = Math.pow(1 - loadRatio, 2);

  const bsfc = 183 + 35 * rpmFactor + 110 * loadFactor;
  // Diesel density ~835 g/L
  const fuelKgPerHour = (bsfc * pKw) / 1000;
  const fuelLph = fuelKgPerHour / 0.835;
  const speed = Math.abs(speedKmh);
  const fuelL100km = speed > 5 ? (fuelLph / speed) * 100 : 99.9;

  return {
    bsfc: Math.round(bsfc),
    fuelLph: Number(fuelLph.toFixed(1)),
    fuelL100km: Number(limit(fuelL100km, 0, 99.9).toFixed(1))
  };
}

export const ease = (u: number): number => u * u * (3 - 2 * u);
export const limit = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));

export const DRIVE_PHASES: [string, number][] = [
  ['Unload', 0.18],
  ['Release', 0.16],
  ['Neutral', 0.12],
  ['Match speeds', 0.38],
  ['Select gear', 0.12],
  ['Re-engage', 0.26],
  ['Restore torque', 0.20]
];

export interface TracePoint {
  t: number;
  rpm: number;
  input: number;
  speed: number;
  torque: number;
  gear: number;
  heat: number;
}

export interface ShiftEvent {
  time: number;
  text: string;
}

export interface DriveShiftJob {
  from: number;
  to: number;
  t: number;
  phase: number;
  startInput: number;
  reason: string;
  phaseProgress?: number;
  phaseTime?: number;
  phaseDuration?: number;
  overallProgress?: number;
  /** Seconds spent in the current phase (simulation time). */
  phaseT?: number;
  /** Durations of the phases already completed. */
  doneT?: number[];
  /** Live speed-matching state while the box is in neutral (phases 2–3). */
  sync?: SyncState;
  /** Set once the control unit has given up on the planned gear and picked another. */
  retargeted?: boolean;
  /** Mirrors sync.brakeOn so the gearbox snapshot can light the countershaft brake only while it actually acts. */
  csBrakeOn?: boolean;
}

/**
 * Speed matching in an unsynchronised box (illustrative values).
 * With the clutch open and the box in neutral, the free side is the clutch disc,
 * input shaft, splitter gears and countershaft. Its speed only changes through:
 *  - oil churning and bearing drag (always, slows it gently),
 *  - the countershaft brake (upshift: slows it hard, released just before the match),
 *  - the clutch closing briefly while the engine runs above the target (downshift).
 * Torques and inertia are referred to the input shaft.
 */
export const SYNC = {
  /** Inertia of the free side referred to the input shaft, kg·m². */
  inertia: 0.3,
  /** Countershaft-brake torque referred to the input shaft, Nm. */
  brakeTorque: 70,
  /** Drag torque = a + b·rpm, Nm. */
  dragA: 4,
  dragB: 0.004,
  /** Speed difference the control unit aims for before sliding the collar in, rpm. */
  aim: 20,
  /** Above this difference at engagement the dog teeth clash (ratchet) instead of sliding in, rpm. */
  clash: 60,
  /** The control unit gives up waiting and engages anyway after this long, s. */
  timeout: 2.5,
  /** Clutch torque per rpm of slip while the clutch is briefly closed to lift the input shaft, Nm/rpm. */
  assistGain: 0.6,
  assistMax: 400,
  /** The engine is held this far above the target so the clutch can pull the input up to it, rpm. */
  engineLead: 40
};

export interface SyncState {
  method: 'countershaft-brake' | 'engine-speed-up' | 'drag-only';
  startInput: number;
  startTarget: number;
  /** Seconds spent matching (real time, slow-motion factor removed). */
  time: number;
  brakeOn: boolean;
  /** Clutch briefly closed to lift the input shaft (downshift). */
  assistOn: boolean;
  /** Energy turned into heat by the countershaft brake, kJ. */
  brakeKJ: number;
  /** Speed difference when the collar was told to slide in, rpm. Set when matching ends. */
  mismatch?: number;
  clashed?: boolean;
}

export interface DriveResult {
  ratio: number;
  connected: boolean;
  torque: number;
  power: number;
  output: number;
  wheel: number;
  speed: number;
  wheelTorque: number;
  left: number;
  right: number;
  input: number;
  delta: number;
  capacity: number;
  transmitted: number;
  heat: number;
  clamp: number;
  mode: 'Open' | 'Locked' | 'Slipping';
  clutchInPower: number;
  clutchOutPower: number;
  bsfc: number;
  fuelLph: number;
  fuelL100km: number;
  topTorqueActive: boolean;
  ecoRollActive: boolean;
  speedLimit: number;
  isGovernorActive: boolean;
}

/** Energy sinks while the truck runs. Positive = absorbing energy from the vehicle. */
export interface EnergySinks {
  engineBrake: number;
  engineDrag: number;
  retarder: number;
  service: number;
  road: number;
  /** Climbing stores energy (+); a descent releases it (−). */
  grade: number;
}
export const emptySinks = (): EnergySinks => ({ engineBrake: 0, engineDrag: 0, retarder: 0, service: 0, road: 0, grade: 0 });

/** Condition of the parts that wear or fail. Used for fault injection; healthy() changes nothing. */
export interface PartCondition {
  /** Share of the countershaft brake's torque that is left, 0..1. */
  csBrake: number;
  /** Share of the clutch's torque capacity that is left, 0..1. */
  clutchCapacity: number;
  /** Torque a clutch that does not release fully still transmits while "open", Nm. */
  clutchDrag: number;
  /** Air-actuated phases (release, select, re-engage) take this many times longer. */
  actuatorSlow: number;
}
export const healthy = (): PartCondition => ({ csBrake: 1, clutchCapacity: 1, clutchDrag: 0, actuatorSlow: 1 });

export class DriveSim {
  v: number = 0;
  w: number = (600 * Math.PI) / 30;
  gear: number = 2;
  range: 'D' | 'N' | 'R' = 'D';
  direction: number = 1;
  throttle: number = 0;
  brake: number = 0;
  mass: number = 18000;
  grade: number = 0;
  engineBrake: boolean = false;
  engineBrakeStage: number = 0; // 0=Off, 1=120kW, 2=230kW, 3=340kW
  retarderStage: number = 0; // 0=Off, 1..5 up to 3500 Nm
  shiftStretch: number = 2;
  rate: number = 1;
  fuel: number = 0;
  tc: number = 0;
  te: number = 0;
  clamp: number = 0;
  input: number = 0;
  accel: number = 0;
  heat: number = 0;
  energy: number = 0;
  time: number = 0;
  lastShift: number = -10;
  job: DriveShiftJob | null = null;
  events: ShiftEvent[] = [];
  reason: string = 'Ready in D. Raise the accelerator to begin a controlled clutch launch.';
  locked: boolean = false;
  force: number = 0;
  road: number = 0;
  brakeForce: number = 0;
  up: number = 1350;
  down: number = 850;
  trace: TracePoint[] = [];
  sampleT: number = 0;
  auto: boolean = true;
  launched: boolean = false;
  notice: string = '';
  noticeUntil: number = 0;

  // Daimler Actros New Features
  topTorqueActive: boolean = false;
  ecoRollEnabled: boolean = true;
  ecoRollActive: boolean = false;
  driveProgram: 'standard' | 'eco' | 'power' = 'standard';
  skipShiftEnabled: boolean = true;
  speedLimit: number = 90; // Default: 90 km/h (EU heavy vehicle statutory road speed limiter)
  isGovernorActive: boolean = false;

  // Actuation events seen by the transmission control (illustrative, not a health score)
  counters: ActuationCounters = emptyCounters();

  // Clutch heat and duty monitor. Survives scenario changes so runs can be compared; cleared on demand.
  monitor: ClutchMonitor = new ClutchMonitor();
  /** 0 = automatic start-gear choice, otherwise force 1st or 2nd for experiments. Survives scenario changes. */
  launchGearOverride: 0 | 1 | 2 = 0;
  /** Where the truck's kinetic/potential energy goes, kW (live) and kJ (accumulated since resetEnergy). */
  sinkPower: EnergySinks = emptySinks();
  sinkEnergy: EnergySinks = emptySinks();

  resetEnergy() {
    this.sinkEnergy = emptySinks();
  }

  /** Teaching aid: the app pauses the simulation at every shift-phase change. Survives scenario changes. */
  stepThrough: boolean = false;
  /** Experiment: switch the countershaft brake off to see how long an upshift takes on drag alone. Survives scenario changes. */
  csBrakeEnabled: boolean = true;
  /** Result of the most recent speed match, for the gearbox card. */
  lastSync: (SyncState & { from: number; to: number }) | null = null;
  /** Part condition used by the Analysis lab. All 1/0 = healthy. Survives scenario changes. */
  condition: PartCondition = healthy();
  /** Set while the engine is brought back up to gearbox speed before EcoRoll ends. */
  ecoRollExiting: boolean = false;
  ecoRollEndedAt: number = -10;
  /** Scripted stop-start manoeuvring (yard shunting). */
  shunt: boolean = false;
  shuntPhase: 'go' | 'stop' | 'wait' = 'go';
  shuntT: number = 0;

  constructor() {
    this.reset();
  }

  reset() {
    Object.assign(this, {
      v: 0,
      w: (600 * Math.PI) / 30,
      gear: 2,
      range: 'D' as const,
      direction: 1,
      throttle: 0,
      brake: 0,
      mass: 18000,
      grade: 0,
      engineBrake: false,
      engineBrakeStage: 0,
      retarderStage: 0,
      shiftStretch: 2,
      rate: 1,
      fuel: 0,
      tc: 0,
      te: 0,
      clamp: 0,
      input: 0,
      accel: 0,
      heat: 0,
      energy: 0,
      time: 0,
      lastShift: -10,
      job: null,
      lastSync: null,
      events: [],
      reason: 'Ready in D. Raise the accelerator to begin a controlled clutch launch.',
      locked: false,
      force: 0,
      road: 0,
      brakeForce: 0,
      up: 1350,
      down: 850,
      trace: [],
      sampleT: 0,
      auto: true,
      launched: false,
      notice: '',
      noticeUntil: 0,
      topTorqueActive: false,
      ecoRollEnabled: true,
      ecoRollActive: false,
      driveProgram: 'standard' as const,
      skipShiftEnabled: true,
      speedLimit: 90,
      isGovernorActive: false,
      ecoRollExiting: false,
      ecoRollEndedAt: -10,
      counters: emptyCounters(),
      shunt: false,
      shuntPhase: 'go' as const,
      shuntT: 0
    });
  }

  ratio(g: number = this.gear): number {
    return g < 0 ? -RATIOS[-g] : RATIOS[g];
  }

  output(): number {
    return ((this.v / MODEL.radius) * MODEL.finalDrive * 30) / Math.PI * this.direction;
  }

  rpm(): number {
    return (this.w * 30) / Math.PI;
  }

  target(g: number): number {
    return Math.abs(this.output() * this.ratio(g));
  }

  log(text: string) {
    this.events.unshift({ time: this.time, text });
    this.events = this.events.slice(0, 16);
  }

  setRange(r: 'D' | 'N' | 'R'): boolean {
    if (!['D', 'N', 'R'].includes(r)) return false;
    if (r !== 'N' && this.v > 0.15 && (r === 'R' ? -1 : 1) !== this.direction) {
      this.notice = 'Direction change blocked: brake to a stop before selecting ' + r + '.';
      this.noticeUntil = this.time + 3;
      this.log(this.notice);
      return false;
    }
    this.job = null;
    this.range = r;
    this.gear = r === 'N' ? 0 : r === 'R' ? -1 : this.v < 0.15 ? this.launchGear() : this.bestGear();
    if (r !== 'N') this.direction = r === 'R' ? -1 : 1;
    this.clamp = 0;
    this.locked = false;
    this.lastShift = this.time;
    this.ecoRollActive = false;
    this.ecoRollExiting = false;
    this.log('Selected ' + r);
    return true;
  }

  launchGear(): number {
    if (this.launchGearOverride) return this.launchGearOverride;
    return this.mass > 22000 || this.grade > 2 ? 1 : 2;
  }

  bestGear(): number {
    let g = 1;
    for (let k = 1; k <= 12; k++) {
      if (this.target(k) >= 950) g = k;
    }
    return g;
  }

  resistance(): number {
    return (
      this.mass * 9.81 * (0.006 + Math.sin(Math.atan(this.grade / 100)) * this.direction) +
      0.5 * 1.225 * 6.5 * this.v * this.v
    );
  }

  /** Called when the box reaches neutral: decide how the free input side will be brought to the new speed. */
  private startSync(j: DriveShiftJob) {
    const up = j.to > j.from;
    j.sync = {
      method: up ? (this.csBrakeEnabled ? 'countershaft-brake' : 'drag-only') : 'engine-speed-up',
      startInput: this.input,
      startTarget: this.target(j.to),
      time: 0,
      brakeOn: false,
      assistOn: false,
      brakeKJ: 0
    };
    j.csBrakeOn = false;
  }

  /** Free-side dynamics while the box is in neutral (phase 2) and while matching speeds (phase 3). */
  private syncStep(j: DriveShiftJob, dt: number, phase: number) {
    const s = j.sync;
    if (!s) return;
    // Slow motion stretches the shift for teaching; scale the physics so the match takes the same share of it.
    const h = dt / this.shiftStretch;
    const target = this.target(j.to);
    const err = this.input - target;
    const wIn = (this.input * Math.PI) / 30;
    let torque = -(SYNC.dragA + SYNC.dragB * this.input);
    s.brakeOn = false;
    s.assistOn = false;
    if (this.condition.clutchDrag > 0) torque += limit((this.rpm() - this.input) * 2, -1, 1) * this.condition.clutchDrag;
    const brakeTorque = SYNC.brakeTorque * this.condition.csBrake;
    if (phase === 3) {
      s.time += h;
      if (s.method === 'countershaft-brake' && err > SYNC.aim * 0.5) {
        // Released just before the match so the shaft does not undershoot.
        torque -= brakeTorque;
        s.brakeOn = true;
        s.brakeKJ += (brakeTorque * wIn * h) / 1000;
      } else if (s.method === 'engine-speed-up' && err < -SYNC.aim * 0.5) {
        const assist = limit((this.rpm() - this.input) * SYNC.assistGain, 0, SYNC.assistMax);
        torque += assist;
        s.assistOn = assist > 0;
      }
    }
    const dRpm = ((torque / SYNC.inertia) * 30) / Math.PI;
    this.input = Math.max(0, this.input + dRpm * h);
    j.csBrakeOn = s.brakeOn;
  }

  private syncFinished(j: DriveShiftJob): boolean {
    const s = j.sync;
    if (!s) return true;
    const err = Math.abs(this.input - this.target(j.to));
    if (err <= SYNC.aim && (j.phaseT ?? 0) >= 0.04 * this.shiftStretch) return true;
    if (s.time < SYNC.timeout) return false;
    // Timed out. If the teeth would clash, the control unit abandons the planned gear once and
    // picks the gear whose speed is closest to where the input shaft is now (often the old gear).
    if (err > SYNC.clash && !j.retargeted) {
      let best = j.to;
      let bestErr = err;
      for (let g = 1; g <= 12; g++) {
        const n = this.target(g);
        if (n < 650 || n > 2000) continue;
        const e = Math.abs(this.input - n);
        if (e < bestErr) {
          best = g;
          bestErr = e;
        }
      }
      if (best !== j.to) {
        const planned = j.to;
        j.to = best;
        j.retargeted = true;
        const tgt = this.target(best);
        s.method = this.input > tgt ? (this.csBrakeEnabled ? 'countershaft-brake' : 'drag-only') : 'engine-speed-up';
        s.startInput = this.input;
        s.startTarget = tgt;
        s.time = 0;
        this.log(`Gear ${planned} could not be matched in ${SYNC.timeout} s; control unit re-selects gear ${best}.`);
        return false;
      }
    }
    return true;
  }

  /** Rough remaining time of the speed match at the current rate, for the phase progress bar (sim seconds). */
  private syncEstimate(j: DriveShiftJob): number {
    const s = j.sync!;
    const err = Math.abs(this.input - this.target(j.to));
    const rate =
      s.method === 'countershaft-brake'
        ? ((SYNC.brakeTorque + SYNC.dragA + SYNC.dragB * this.input) / SYNC.inertia) * (30 / Math.PI)
        : s.method === 'engine-speed-up'
        ? ((SYNC.assistMax * 0.5) / SYNC.inertia) * (30 / Math.PI)
        : ((SYNC.dragA + SYNC.dragB * this.input) / SYNC.inertia) * (30 / Math.PI);
    const remain = Math.min(Math.max(0, err - SYNC.aim) / Math.max(rate, 1), SYNC.timeout - s.time);
    return (j.phaseT ?? 0) + Math.max(0, remain) * this.shiftStretch;
  }

  private endSync(j: DriveShiftJob) {
    const s = j.sync;
    if (!s) return;
    const mismatch = this.input - this.target(j.to);
    s.mismatch = mismatch;
    s.clashed = Math.abs(mismatch) > SYNC.clash;
    s.brakeOn = false;
    s.assistOn = false;
    j.csBrakeOn = false;
    this.lastSync = { ...s, from: j.from, to: j.to };
    const how =
      s.method === 'countershaft-brake'
        ? 'countershaft brake'
        : s.method === 'engine-speed-up'
        ? 'engine speed-up through the clutch'
        : 'shaft drag only (countershaft brake off)';
    if (s.clashed) {
      this.log(`Dog clutch clash: ${Math.round(Math.abs(mismatch))} rpm mismatch after ${s.time.toFixed(2)} s (${how}); teeth ratchet before engaging.`);
    } else {
      this.log(`Speeds matched in ${s.time.toFixed(2)} s via ${how} (${Math.round(Math.abs(s.startInput - s.startTarget))} rpm gap).`);
    }
  }

  shift(to: number, reason: string): boolean {
    if (this.job || this.gear < 1 || to < 1 || to > 12 || to === this.gear) return false;
    const n = this.target(to);
    if (n < 650 || n > 2000) {
      this.notice = 'Shift blocked: candidate ' + to + ' would require ' + Math.round(n) + ' rpm (model window 650–2,000).';
      this.noticeUntil = this.time + 3;
      this.log(this.notice);
      return false;
    }
    this.job = { from: this.gear, to, t: 0, phase: 0, startInput: this.input, reason, phaseT: 0, doneT: [] };
    this.reason = reason;
    this.log(this.gear + ' → ' + to + ' · ' + reason);
    return true;
  }

  decide() {
    const speedKmh = this.v * 3.6;
    const govTarget = this.direction < 0 ? 12 : this.speedLimit > 0 ? this.speedLimit : 140;
    const govFactor = limit((govTarget - speedKmh) / 3, 0, 1);
    const p = this.brake > 0.02 ? 0 : this.throttle * govFactor;
    this.isGovernorActive = this.speedLimit > 0 && this.throttle > 0.05 && speedKmh >= (this.speedLimit - 3);
    const rpm = this.rpm();
    const load = Math.max(0, this.grade) * Math.min(this.mass / 18000, 2);

    // Adjust shift thresholds based on Driving Program
    const progOffset = this.driveProgram === 'eco' ? -80 : this.driveProgram === 'power' ? 120 : 0;
    this.up = Math.min(1950, 1350 + 400 * p + Math.min(130, load * 20) + progOffset);
    this.down = 850 + 200 * p + (this.driveProgram === 'power' ? 100 : 0);

    // Top Torque evaluation (Gears 7..12, throttle > 70% or climbing load)
    this.topTorqueActive = this.gear >= 7 && (p > 0.7 || (this.grade > 1.5 && p > 0.4));

    if (this.job) {
      this.reason = this.job.reason;
      return;
    }

    // EcoRoll: automatic neutral coasting on slight descents (about -1% to -4%) at cruise speed.
    // Entry and exit use different limits. With one shared limit the governor's pedal cut near the set
    // speed made EcoRoll switch on and off every few hundredths of a second, slamming the clutch each time.
    const allowed =
      this.ecoRollEnabled &&
      this.auto &&
      this.range === 'D' &&
      this.brake < 0.02 &&
      this.engineBrakeStage === 0 &&
      !this.engineBrake &&
      this.retarderStage === 0;
    if (!this.ecoRollActive) {
      if (allowed && this.launched && speedKmh > 45 && speedKmh < 92 && this.grade < -0.8 && this.grade > -4.0 && p < 0.05 && this.time - this.ecoRollEndedAt > 3) {
        this.ecoRollActive = true;
        this.ecoRollExiting = false;
        this.log('EcoRoll engaged: engine idling, uncoupled coasting on ' + this.grade.toFixed(1) + '% descent.');
      }
    } else if (!this.ecoRollExiting) {
      // While rolling, the driver (or cruise control) only asks for drive again once speed has dropped 4 km/h.
      const demand = this.throttle * limit((govTarget - 4 - speedKmh) / 3, 0, 1);
      const roadOk = this.grade < -0.4 && this.grade > -4.5 && speedKmh > 40 && speedKmh < 95;
      if (!allowed || !roadOk || demand > 0.05) {
        this.ecoRollExiting = true;
        this.gear = this.bestGear();
      }
    }
    if (this.ecoRollActive && this.ecoRollExiting) {
      // Bring the engine up to gearbox speed first, then close the clutch.
      this.gear = this.bestGear();
      if (Math.abs(this.rpm() - this.target(this.gear)) < 30) {
        this.ecoRollActive = false;
        this.ecoRollExiting = false;
        this.ecoRollEndedAt = this.time;
        this.log('EcoRoll ended: engine matched to gear ' + this.gear + ', drive restored.');
      }
    }
    if (this.ecoRollActive) {
      this.reason = this.ecoRollExiting
        ? 'EcoRoll ending: the engine is speeding up to match the gearbox before the clutch closes.'
        : 'EcoRoll active: free kinetic coasting on downhill gradient. Engine at 600 RPM idle.';
      return;
    }

    if (this.range === 'N') {
      this.reason = 'Neutral: the engine is disconnected; road forces change vehicle speed.';
      return;
    }
    if (this.v < 0.1 && this.range === 'D') {
      this.gear = this.launchGear();
      this.launched = false;
      this.reason =
        'Launch in ' +
        this.gear +
        ': ' +
        (this.gear === 1
          ? 'higher mass or uphill grade needs more wheel torque.'
          : 'light-load second-gear launch is assumed.');
      return;
    }
    if (!this.auto) {
      this.reason = 'Manual teaching mode: use − / + to request a guarded shift.';
      return;
    }
    if (this.gear < 1) {
      this.reason = 'Reverse uses a fixed ratio; brake before changing direction.';
      return;
    }
    if (this.time - this.lastShift < 2.2 && rpm < 1900) {
      this.reason = 'Hold: dwell period prevents immediate shift hunting.';
      return;
    }
    if (!this.locked || !this.launched) {
      this.reason = 'Hold: clutch is taking up drive; wait for speed matching.';
      return;
    }

    const lower = this.target(this.gear - 1);
    const higher = this.target(this.gear + 1);
    const higherSkip = this.target(this.gear + 2);

    // Kickdown (>92% accelerator)
    if (this.gear > 1 && p > 0.92 && rpm < 1350 && lower <= 1900 && lower >= 1100) {
      this.shift(this.gear - 1, 'Kickdown: >92% accelerator; lower ratio raises engine speed into the power band.');
      return;
    }

    // Downshift
    if (this.gear > 1 && rpm < this.down && lower <= 1900) {
      this.shift(
        this.gear - 1,
        (this.brake > 0.02 || this.engineBrakeStage > 0 ? 'Braking downshift' : 'Load downshift') +
          ': ' +
          Math.round(rpm) +
          ' rpm below ' +
          Math.round(this.down) +
          ' rpm threshold.'
      );
      return;
    }

    // Upshift (with PowerShift 3 Intelligent Skip-Shifting)
    if (this.gear < 12 && rpm > this.up) {
      // Check if a 2-gear skip shift is feasible (PowerShift 3 Block Shift)
      const canSkip =
        this.skipShiftEnabled &&
        this.gear <= 10 &&
        this.mass <= 25000 &&
        this.grade <= 1.0 &&
        higherSkip >= 950 &&
        higherSkip <= 1450 &&
        this.driveProgram !== 'power';

      if (canSkip) {
        this.shift(
          this.gear + 2,
          'PowerShift 3 skip-shift: ' + this.gear + ' → ' + (this.gear + 2) + ' (light load / flat terrain, next ≈ ' + Math.round(higherSkip) + ' rpm).'
        );
        return;
      }

      const nextForce =
        ((fullTorque(higher, this.topTorqueActive) * Math.max(0.1, p) * this.ratio(this.gear + 1) * MODEL.finalDrive) /
          MODEL.radius) *
        MODEL.efficiency;

      if (higher < 950) {
        this.reason = 'Hold: next gear would fall below 950 rpm.';
        return;
      }
      if (p > 0.15 && this.grade > 0 && nextForce < this.resistance() * 1.08 && rpm < 1950) {
        this.reason = this.topTorqueActive
          ? 'Top Torque active (+200 Nm): holding gear ' + this.gear + ' to crest incline without downshift.'
          : 'Hold for hill: next gear has insufficient estimated tractive-force reserve.';
        return;
      }
      this.shift(
        this.gear + 1,
        'Upshift: ' + Math.round(rpm) + ' rpm exceeds ' + Math.round(this.up) + ' rpm; next gear ≈ ' + Math.round(higher) + ' rpm.'
      );
      return;
    }

    this.reason =
      rpm > 2050
        ? 'Overspeed in this model: apply auxiliary or service brake.'
        : this.topTorqueActive
        ? 'Top Torque active (+200 Nm pulling boost in gear ' + this.gear + ').'
        : this.throttle > 0.02
        ? 'Hold gear ' + this.gear + ': RPM stays between the downshift and upshift thresholds.'
        : 'Coasting: fuel demand falls; road resistance slows the truck.';
  }

  /** Scripted yard shunting: creep to ~6 km/h, brake to a stop, wait, repeat. */
  /** Hand control back to the driver: stop the script and release both scripted pedals. */
  stopShunt() {
    if (!this.shunt) return;
    this.shunt = false;
    this.throttle = 0;
    this.brake = 0;
  }

  driveShunt(dt: number) {
    this.shuntT += dt;
    const kmh = this.v * 3.6;
    if (this.shuntPhase === 'go') {
      this.throttle = 0.35;
      this.brake = 0;
      if (kmh > 6) { this.shuntPhase = 'stop'; this.shuntT = 0; }
    } else if (this.shuntPhase === 'stop') {
      this.throttle = 0;
      this.brake = 0.6;
      if (this.v < 0.01) { this.shuntPhase = 'wait'; this.shuntT = 0; }
    } else {
      this.throttle = 0;
      this.brake = 0.6;
      if (this.shuntT > 1.5) { this.shuntPhase = 'go'; this.shuntT = 0; }
    }
  }

  step(dt: number) {
    this.time += dt;
    if (this.shunt) this.driveShunt(dt);
    this.decide();
    let phase = -1;
    let u = 0;
    let scale = 1;
    let cap = 1;
    let servo = false;

    let shiftDone = false;
    if (this.job) {
      const j = this.job;
      j.t += dt;
      if (j.to < j.from && this.target(j.to) > 2000) {
        j.to = j.from;
        j.t = 0;
        j.phase = 0;
        j.phaseT = 0;
        j.doneT = [];
        j.sync = undefined;
        j.reason = 'Downshift cancelled: rising road speed would exceed the target-RPM guard.';
        this.log(j.reason);
      }
      const stretch = this.shiftStretch;
      j.phaseT = (j.phaseT ?? 0) + dt;
      j.doneT = j.doneT ?? [];
      // Every phase has a fixed length except "Match speeds", which lasts until the input shaft
      // is within SYNC.aim of the target (or the control unit times out).
      const fixed = (k: number) => DRIVE_PHASES[k][1] * stretch * (k === 1 || k === 4 || k === 5 ? this.condition.actuatorSlow : 1);
      while (j.phase < 6) {
        const k = j.phase;
        const done = k === 3 ? this.syncFinished(j) : j.phaseT >= fixed(k);
        if (!done) break;
        if (k === 3) this.endSync(j);
        j.doneT.push(j.phaseT);
        j.phaseT = k === 3 ? 0 : j.phaseT - fixed(k);
        j.phase = k + 1;
        if (j.phase === 2) this.startSync(j);
      }
      if (j.phase === 6 && j.phaseT >= fixed(6)) shiftDone = true;
      phase = j.phase;
      const live = j.sync && phase === 3 ? this.syncEstimate(j) : 0;
      const phaseDur = phase === 3 ? Math.max(j.phaseT, live) : fixed(phase);
      const rawProgress = limit(j.phaseT / Math.max(phaseDur, 1e-6), 0, 1);
      j.phaseProgress = rawProgress;
      j.phaseTime = j.phaseT;
      j.phaseDuration = phaseDur;
      const doneSum = j.doneT.reduce((a, x) => a + x, 0);
      let rest = 0;
      for (let k = phase + 1; k < 7; k++) rest += k === 3 ? fixed(3) : fixed(k);
      j.overallProgress = limit((doneSum + j.phaseT) / (doneSum + phaseDur + rest), 0, 1);
      u = ease(rawProgress);
      this.gear = phase < 2 ? j.from : phase < 4 ? 0 : j.to;
      scale = phase === 0 ? 1 - u : phase === 6 ? u : 0;
      cap = phase === 0 ? 1 : phase === 1 ? 1 - u : phase === 5 ? u : phase === 6 ? 1 : 0;
      servo = phase >= 3 && phase <= 4;
      if (phase === 2 || phase === 3) this.syncStep(j, dt, phase);
      if (phase >= 4) this.input = this.target(j.to);
    }

    const speedKmhNow = this.v * 3.6;
    const govTargetStep = this.direction < 0 ? 12 : this.speedLimit > 0 ? this.speedLimit : 140;
    let pedal = this.brake > 0.02 ? 0 : this.throttle;
    pedal *= limit((govTargetStep - speedKmhNow) / 3, 0, 1);
    this.fuel += (pedal - this.fuel) * (1 - Math.exp(-dt / 0.3));
    if (this.brake > 0.02 || this.ecoRollActive) this.fuel = 0;

    const rpm = this.rpm();
    const J = 4;
    const dragTorque = (40 + rpm * 0.025) * (1 - this.fuel);
    let ebTorque = 0;
    let te = fullTorque(limit(rpm, 600, 2000), this.topTorqueActive) * this.fuel * scale - dragTorque;

    // 3-Stage High Performance Engine Brake (HPEB: up to 340 kW at 2,300 RPM)
    const effectiveBrakeStage = this.engineBrakeStage > 0 ? this.engineBrakeStage : this.engineBrake ? 2 : 0;
    if (effectiveBrakeStage > 0 && pedal < 0.02 && this.input > 650 && this.gear !== 0 && !this.ecoRollActive) {
      const stagePowerKw = effectiveBrakeStage === 1 ? 120 : effectiveBrakeStage === 2 ? 230 : 340;
      const brakeTorqueNm = (stagePowerKw * 9549.296586) / Math.max(800, rpm);
      ebTorque = brakeTorqueNm * limit(rpm / 2000, 0.4, 1.2);
      te -= ebTorque;
    }

    te += limit((600 - rpm) * 12, 0, 850);
    if (servo && this.job) {
      // On a downshift the engine is held a little above the target so the briefly closed clutch can pull the input shaft up.
      const lead = this.job.sync?.method === 'engine-speed-up' && this.job.phase === 3 ? SYNC.engineLead : 0;
      te = limit(((Math.max(600, this.target(this.job.to) + lead) * Math.PI) / 30 - this.w) * (J / 0.12), -700, 1100);
    }
    if (this.ecoRollActive && this.ecoRollExiting) {
      te = limit(((this.target(this.gear) * Math.PI) / 30 - this.w) * (J / 0.12), -700, 1100);
    }
    if (rpm > 2100) te = Math.min(te, -400);
    this.te = te;

    const rr = (Math.abs(this.ratio()) * MODEL.finalDrive) / MODEL.radius;

    if (this.ecoRollActive) {
      // Disengaged clutch during EcoRoll coasting
      cap = 0;
    } else if (!this.job) {
      if (this.gear === 0) cap = 0;
      else if (this.input > 650) cap = 1;
      else cap = limit((rpm - 600) / 240, 0, 1) * limit(pedal * 2.2, 0, 1);
    }
    cap *= limit((rpm - 480) / 100, 0, 1);
    if (this.v < 0.1 && pedal < 0.02) cap = 0;

    const capacity = 2800 * cap * this.condition.clutchCapacity;
    this.clamp = cap * 100;
    // Downshift speed match: the clutch closes partly for a moment so the engine can lift the input shaft.
    if (this.job?.sync?.assistOn) this.clamp = 30;
    const resist = this.resistance();

    // Voith Secondary Water Retarder braking force (up to 3,500 Nm at driveline)
    // A hydrodynamic retarder needs rotor speed: its torque fades at low road speed (illustrative fade below ~25 km/h).
    const retarderTorqueNm = (this.retarderStage / 5) * 3500 * limit((this.v * 3.6) / 25, 0, 1);
    const retarderBrakeForce = (retarderTorqueNm * MODEL.finalDrive) / MODEL.radius;

    const serviceBraking = this.brake * this.mass * 4;
    const totalBraking = serviceBraking + retarderBrakeForce;
    this.road = resist;
    this.brakeForce = totalBraking;

    const external = Math.min(resist + totalBraking, (this.v * this.mass) / dt);
    const wf = this.w + (te * dt) / J;
    const vf = this.v - (external * dt) / this.mass;
    const slipFree = wf - vf * rr;
    const eta = slipFree >= 0 ? MODEL.efficiency : 1 / MODEL.efficiency;
    const lockTorque = rr && !this.ecoRollActive ? slipFree / (dt * (1 / J + (rr * rr * eta) / this.mass)) : 0;
    this.tc = this.gear === 0 || this.ecoRollActive ? 0 : limit(lockTorque, -capacity, capacity);
    this.w = Math.max(0, wf - (this.tc * dt) / J);
    const oldV = this.v;
    this.v = Math.max(0, vf + (((this.tc * rr * eta) / this.mass) * dt));
    this.accel = (this.v - oldV) / dt;
    this.force = this.tc * rr * eta * this.direction;

    // Energy bookkeeping (kW). Overrun: the wheels drive the engine through the clutch.
    {
      const v = this.v;
      const toEngine = Math.max(0, -this.tc) * this.w / 1000;
      const ebShare = ebTorque + dragTorque > 0 ? ebTorque / (ebTorque + dragTorque) : 0;
      const wheelIn = Math.max(0, -this.force * this.direction) * v / 1000;
      const rolling = this.mass * 9.81 * 0.006;
      const aero = 0.5 * 1.225 * 6.5 * v * v;
      const sp: EnergySinks = {
        engineBrake: toEngine * ebShare,
        engineDrag: toEngine * (1 - ebShare),
        retarder: v > 0.05 ? (retarderBrakeForce * v) / 1000 : 0,
        service: v > 0.05 ? (serviceBraking * v) / 1000 : 0,
        // Rolling + air drag, plus driveline friction while the wheels drive the engine.
        road: ((rolling + aero) * v) / 1000 + Math.max(0, wheelIn - toEngine),
        grade: (this.mass * 9.81 * Math.sin(Math.atan(this.grade / 100)) * this.direction * v) / 1000
      };
      this.sinkPower = sp;
      const e = this.sinkEnergy;
      e.engineBrake += sp.engineBrake * dt;
      e.engineDrag += sp.engineDrag * dt;
      e.retarder += sp.retarder * dt;
      e.service += sp.service * dt;
      e.road += sp.road * dt;
      e.grade += sp.grade * dt;
    }

    if (this.gear !== 0 && !this.ecoRollActive) this.input = this.target(this.gear);
    else if (phase !== 2 && phase !== 3) this.input *= Math.exp(-dt / 0.8);

    const delta = this.rpm() - this.input;
    this.locked = cap > 0 && this.gear !== 0 && !this.ecoRollActive && Math.abs(delta) < 0.1;
    if (this.locked && rpm > 1100 && !this.launched) {
      this.launched = true;
      this.counters = { ...this.counters, clutchEngagements: this.counters.clutchEngagements + 1 };
    }

    this.heat = this.gear === 0 || cap === 0 || this.ecoRollActive ? 0 : Math.abs(this.tc * delta) / 9549.296586;
    this.energy += this.heat * dt;

    if (this.job && shiftDone) {
      if (this.job.to !== this.job.from)
        this.counters = countShift(this.counters, this.job.from, this.job.to, {
          csBrakeUsed: (this.job.sync?.brakeKJ ?? 0) > 0,
          clashed: !!this.job.sync?.clashed
        });
      this.gear = this.job.to;
      this.job = null;
      this.lastShift = this.time;
      this.log('Gear ' + this.gear + ' coupled; torque restored.');
    }
    if (this.v < 0.08 && this.brake > 0.02) {
      this.v = 0;
      if (this.job) {
        this.job = null;
        this.log('Shift cancelled at stop; launch ratio reselected.');
      }
      this.gear = this.range === 'D' ? this.launchGear() : this.range === 'R' ? -1 : 0;
      this.launched = false;
      this.locked = false;
      this.clamp = 0;
      this.tc = 0;
      this.heat = 0;
      this.force = 0;
      this.ecoRollActive = false;
      this.ecoRollExiting = false;
    }

    this.monitor.update({
      dt,
      time: this.time,
      slipKw: this.heat,
      speedMs: this.v,
      gear: this.gear,
      shifting: !!this.job,
      shiftFrom: this.job?.from,
      shiftTo: this.job?.to,
      launched: this.launched,
      massKg: this.mass,
      gradePct: this.grade
    });

    this.sampleT += dt;
    if (this.sampleT >= 0.12) {
      this.sampleT = 0;
      this.trace.push({
        t: this.time,
        rpm: this.rpm(),
        input: this.input,
        speed: this.v * 3.6,
        torque: this.tc,
        gear: this.gear,
        heat: this.heat
      });
      if (this.trace.length > 500) this.trace.shift();
    }
  }

  result(turn: number = 0): DriveResult {
    const ratio = this.ratio();
    const output = this.output();
    const wheel = output / MODEL.finalDrive;
    const input = this.input;
    const delta = this.rpm() - input;
    const transmitted = this.tc;
    const speed = this.v * 3.6 * this.direction;
    const fuel = calculateBsfcAndFuel(this.rpm(), Math.max(0, this.te), speed);

    return {
      ratio,
      connected: Math.abs(transmitted) > 1 && this.gear !== 0 && !this.ecoRollActive,
      torque: this.te,
      power: (this.te * this.rpm()) / 9549.296586,
      output,
      wheel,
      speed,
      wheelTorque: this.force * MODEL.radius,
      left: wheel * (1 + turn / 100),
      right: wheel * (1 - turn / 100),
      input,
      delta,
      capacity: (2800 * this.clamp) / 100,
      transmitted,
      heat: this.heat,
      clamp: this.clamp,
      mode: this.clamp < 0.01 || this.ecoRollActive ? 'Open' : this.locked ? 'Locked' : 'Slipping',
      clutchInPower: (transmitted * this.rpm()) / 9549.296586,
      clutchOutPower: (transmitted * input) / 9549.296586,
      bsfc: fuel.bsfc,
      fuelLph: fuel.fuelLph,
      fuelL100km: fuel.fuelL100km,
      topTorqueActive: this.topTorqueActive,
      ecoRollActive: this.ecoRollActive,
      speedLimit: this.speedLimit,
      isGovernorActive: this.isGovernorActive
    };
  }

  preset(name: string) {
    // reset() restarts simulation time, so an event still open would get a negative duration.
    this.monitor.abortOpen();
    this.reset();
    this.resetEnergy();
    if (name === 'hill') {
      this.mass = 40000;
      this.grade = 5;
      this.gear = 1;
      this.throttle = 0.8;
    } else if (name === 'kickdown') {
      this.v = 50 / 3.6;
      this.gear = 10;
      this.w = (this.target(10) * Math.PI) / 30;
      this.input = this.rpm();
      this.throttle = 0.35;
      this.fuel = 0.35;
      this.clamp = 100;
      this.locked = true;
      this.launched = true;
      this.reason = 'Cruising at 50 km/h. Move the accelerator past 92% to request kickdown.';
    } else if (name === 'braking') {
      this.v = 80 / 3.6;
      this.gear = 12;
      this.w = (this.target(12) * Math.PI) / 30;
      this.input = this.rpm();
      this.clamp = 100;
      this.locked = true;
      this.launched = true;
      this.reason = 'Coasting at 80 km/h. Apply auxiliary engine brake or retarder to decelerate wear-free.';
    } else if (name === 'launch') {
      this.throttle = 0.65;
    } else if (name === 'flat40') {
      this.mass = 40000;
      this.grade = 0;
      this.throttle = 0.65;
    } else if (name === 'descent') {
      this.mass = 40000;
      this.grade = -5;
      this.v = 70 / 3.6;
      this.gear = this.bestGear();
      this.w = (this.target(this.gear) * Math.PI) / 30;
      this.input = this.rpm();
      this.clamp = 100;
      this.locked = true;
      this.launched = true;
      this.reason = '40 t on a 5% descent at 70 km/h. Gravity keeps adding energy: hold the speed with the engine brake and retarder.';
    } else if (name === 'shunt') {
      this.mass = 40000;
      this.grade = 0;
      this.shunt = true;
      this.reason = 'Yard shunting: the truck creeps to about 6 km/h, stops and starts again. Touch a pedal to take over.';
    }
    this.gear = this.v < 0.1 ? this.launchGear() : this.gear;
    this.log('Scenario: ' + name);
  }
}

export interface ConverterResult {
  sr: number;
  tr: number;
  pumpRpm: number;
  turbineRpm: number;
  pumpTorque: number;
  turbineTorque: number;
  efficiency: number;
  heat: number;
  locked: boolean;
  stator: string;
}

export function converterResult(pumpRpm: number, speedRatio: number, lock: boolean): ConverterResult {
  const sr = lock ? 1 : limit(speedRatio, 0, 0.98);
  const tr = lock ? 1 : 1 + 1.1 * Math.max(0, 1 - sr / 0.85);
  const pumpTorque = 900;
  return {
    sr,
    tr,
    pumpRpm,
    turbineRpm: pumpRpm * sr,
    pumpTorque,
    turbineTorque: pumpTorque * tr,
    efficiency: sr * tr,
    heat: ((pumpTorque * pumpRpm) / 9549.296586) * (1 - sr * tr),
    locked: lock,
    stator: sr < 0.85 && !lock ? 'Holding reaction' : 'Freewheeling'
  };
}
