export interface SimState {
  rpm: number;
  load: number;
  gear: number;
  clutch: boolean;
  brake: boolean;
  cutaway: boolean;
  labels: boolean;
  turn: number;
  adblue: boolean;
  regen: boolean;
  temp: number;
  soot: number;
  running: boolean;
  view: string;
  explode: number;
  slow: number;
  flow: boolean;
  clamp: number;
  inputRpm: number;
  clutchMode: string;
  coastOutput: number;
  torqueScale: number;
  clutchEnergy: number;
  // New Daimler Actros enhancements
  engineBrakeStage: number; // 0, 1, 2, 3
  retarderStage: number; // 0..5
  topTorqueActive: boolean;
  ecoRollActive: boolean;
  ecoRollEnabled: boolean;
  driveProgram: 'standard' | 'eco' | 'power';
  skipShiftEnabled: boolean;
  speedLimit: number;
  isGovernorActive: boolean;
}

export interface ClutchBenchJob {
  t: number;
  duration: number;
  input: number;
  clamp: number;
}

export interface BenchShiftJob {
  from: number;
  to: number;
  output: number;
  startRpm: number;
  startInput: number;
  target: number;
  t: number;
  total: number;
  phase: number;
  phaseProgress?: number;
  phaseTime?: number;
  phaseDuration?: number;
  overallProgress?: number;
}

export interface ClutchHeatPoint {
  engine: number;
  input: number;
  torque: number;
  heat: number;
}

export interface CalculatedValues {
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
  // Telemetry
  bsfc: number; // g/kWh
  fuelLph: number; // L/h
  fuelL100km: number; // L/100km
  topTorqueActive: boolean;
  ecoRollActive: boolean;
  speedLimit: number;
  isGovernorActive: boolean;
}
