import React from 'react';
import { RATIOS } from '../sim/physics';
import { SimState } from '../types';

interface DriverControlsProps {
  mode: 'drive' | 'bench';
  view: string;
  running: boolean;
  onTogglePlay: () => void;
  onReset: () => void;
  // Drive mode states
  driveScenario: string;
  onSelectDriveScenario: (scenario: string) => void;
  driveRange: 'D' | 'N' | 'R';
  onSetDriveRange: (range: 'D' | 'N' | 'R') => void;
  throttle: number;
  onSetThrottle: (t: number) => void;
  brake: number;
  onSetBrake: (b: number) => void;
  engineBrakeStage: number;
  onSetEngineBrakeStage: (stage: number) => void;
  retarderStage: number;
  onSetRetarderStage: (stage: number) => void;
  ecoRollEnabled: boolean;
  onSetEcoRollEnabled: (enabled: boolean) => void;
  driveProgram: 'standard' | 'eco' | 'power';
  onSetDriveProgram: (prog: 'standard' | 'eco' | 'power') => void;
  skipShiftEnabled: boolean;
  onSetSkipShiftEnabled: (enabled: boolean) => void;
  mass: number;
  onSetMass: (m: number) => void;
  grade: number;
  onSetGrade: (g: number) => void;
  autoGear: boolean;
  onSetAutoGear: (a: boolean) => void;
  onShiftDrive: (delta: number) => void;
  simRate: number;
  onSetSimRate: (r: number) => void;
  shiftStretch: number;
  onSetShiftStretch: (s: number) => void;
  isShifting: boolean;
  speedLimit: number;
  onSetSpeedLimit: (limit: number) => void;
  // Converter bench states
  converterPump: number;
  onSetConverterPump: (p: number) => void;
  converterRatio: number;
  onSetConverterRatio: (r: number) => void;
  converterLock: boolean;
  onSetConverterLock: (l: boolean) => void;
  onConverterStall: () => void;
  onConverterCouple: () => void;
  // Steady bench states
  benchScenario: string;
  onSelectBenchScenario: (s: string) => void;
  benchRpm: number;
  onSetBenchRpm: (rpm: number) => void;
  benchLoad: number;
  onSetBenchLoad: (l: number) => void;
  benchGear: number;
  onSetBenchGear: (g: number) => void;
  benchClutch: boolean;
  onSetBenchClutch: (c: boolean) => void;
  benchBrake: boolean;
  onSetBenchBrake: (b: boolean) => void;
  benchDisabled: boolean;
  // 3D inspection states
  simState: SimState;
  onUpdateSimState: (updater: Partial<SimState>) => void;
}

export const DriverControls: React.FC<DriverControlsProps> = ({
  mode,
  view,
  running,
  onTogglePlay,
  onReset,
  driveScenario,
  onSelectDriveScenario,
  driveRange,
  onSetDriveRange,
  throttle,
  onSetThrottle,
  brake,
  onSetBrake,
  engineBrakeStage,
  onSetEngineBrakeStage,
  retarderStage,
  onSetRetarderStage,
  ecoRollEnabled,
  onSetEcoRollEnabled,
  driveProgram,
  onSetDriveProgram,
  skipShiftEnabled,
  onSetSkipShiftEnabled,
  mass,
  onSetMass,
  grade,
  onSetGrade,
  autoGear,
  onSetAutoGear,
  onShiftDrive,
  simRate,
  onSetSimRate,
  shiftStretch,
  onSetShiftStretch,
  isShifting,
  speedLimit,
  onSetSpeedLimit,
  converterPump,
  onSetConverterPump,
  converterRatio,
  onSetConverterRatio,
  converterLock,
  onSetConverterLock,
  onConverterStall,
  onConverterCouple,
  benchScenario,
  onSelectBenchScenario,
  benchRpm,
  onSetBenchRpm,
  benchLoad,
  onSetBenchLoad,
  benchGear,
  onSetBenchGear,
  benchClutch,
  onSetBenchClutch,
  benchBrake,
  onSetBenchBrake,
  benchDisabled,
  simState,
  onUpdateSimState
}) => {
  const isConverter = view === 'converter';

  const engineBrakeLabels = ['Off', 'Stage 1 (120 kW)', 'Stage 2 (230 kW)', 'Stage 3 (340 kW)'];

  return (
    <aside className="control" aria-label="Simulation controls">
      <div className="pair">
        <button
          className="primary"
          id="play"
          aria-pressed={running}
          onClick={onTogglePlay}
        >
          {running ? 'Pause' : 'Resume'}
        </button>
        <button id="reset" onClick={onReset}>
          Reset
        </button>
      </div>

      {/* Drive mode controls */}
      {!isConverter && mode === 'drive' && (
        <div className="drive-only truck-only" style={{ display: 'block' }}>
          <label htmlFor="drive-scenario">Experiment</label>
          <select
            id="drive-scenario"
            value={driveScenario}
            onChange={(e) => onSelectDriveScenario(e.target.value)}
          >
            <option value="ready">Ready at standstill</option>
            <option value="launch">Accelerate from rest</option>
            <option value="flat40">40 t · flat start</option>
            <option value="hill">40 t · 5% hill start</option>
            <option value="shunt">40 t · yard shunting (stop-start)</option>
            <option value="kickdown">50 km/h · try kickdown</option>
            <option value="braking">80 km/h · auxiliary braking test</option>
            <option value="descent">40 t · 5% descent at 70 km/h</option>
          </select>

          <div className="pair" style={{ marginTop: '12px' }}>
            <div style={{ flex: 1 }}>
              <label htmlFor="drive-range" style={{ marginTop: 0 }}>Direction</label>
              <select
                id="drive-range"
                value={driveRange}
                onChange={(e) => onSetDriveRange(e.target.value as 'D' | 'N' | 'R')}
              >
                <option value="D">D · Drive</option>
                <option value="N">N · Neutral</option>
                <option value="R">R · Reverse</option>
              </select>
            </div>
            <div style={{ flex: 1 }}>
              <label htmlFor="drive-program" style={{ marginTop: 0 }}>Program</label>
              <select
                id="drive-program"
                value={driveProgram}
                onChange={(e) => onSetDriveProgram(e.target.value as 'standard' | 'eco' | 'power')}
              >
                <option value="standard">Standard</option>
                <option value="eco">Eco (Economy)</option>
                <option value="power">Power</option>
              </select>
            </div>
          </div>

          <div className="pedal accelerator">
            <label htmlFor="accelerator">
              Accelerator <output id="accelerator-value">{Math.round(throttle * 100)}%</output>
            </label>
            <input
              id="accelerator"
              type="range"
              min="0"
              max="100"
              value={Math.round(throttle * 100)}
              onChange={(e) => onSetThrottle(Number(e.target.value) / 100)}
            />
            <div className="pedal-track">
              <i id="accelerator-fill" style={{ width: `${throttle * 100}%` }} />
            </div>
          </div>

          <div className="pedal service-brake">
            <label htmlFor="service-brake">
              Service brake <output id="service-brake-value">{Math.round(brake * 100)}%</output>
            </label>
            <input
              id="service-brake"
              type="range"
              min="0"
              max="100"
              value={Math.round(brake * 100)}
              onChange={(e) => onSetBrake(Number(e.target.value) / 100)}
            />
            <div className="pedal-track">
              <i id="service-brake-fill" style={{ width: `${brake * 100}%` }} />
            </div>
          </div>

          <div className="pair">
            <button
              id="pedals-off"
              onClick={() => {
                onSetThrottle(0);
                onSetBrake(0);
              }}
            >
              Release pedals
            </button>
            <button
              id="stop-truck"
              onClick={() => {
                onSetThrottle(0);
                onSetBrake(1);
              }}
            >
              Full brake
            </button>
          </div>

          <details className="drive-settings" open>
            <summary>Truck and road</summary>
            <label htmlFor="truck-mass">
              Combination mass <output id="truck-mass-value">{Math.round(mass / 1000)} t</output>
            </label>
            <input
              id="truck-mass"
              type="range"
              min="8"
              max="40"
              value={Math.round(mass / 1000)}
              step="1"
              onChange={(e) => onSetMass(Number(e.target.value) * 1000)}
            />

            <label htmlFor="road-grade">
              Road gradient <output id="road-grade-value">{grade.toFixed(1)}%</output>
            </label>
            <input
              id="road-grade"
              type="range"
              min="-8"
              max="8"
              value={grade}
              step="0.5"
              onChange={(e) => onSetGrade(Number(e.target.value))}
            />

            <label htmlFor="speed-limit">Speed limiter</label>
            <select
              id="speed-limit"
              value={speedLimit}
              onChange={(e) => onSetSpeedLimit(Number(e.target.value))}
            >
              <option value="90">90 km/h · EU legal heavy truck limit (standard)</option>
              <option value="85">85 km/h · Fleet economy governor</option>
              <option value="100">100 km/h · Express delivery</option>
              <option value="0">Unrestricted · Test bench (up to 140 km/h)</option>
            </select>
          </details>

          <details className="drive-settings">
            <summary>Engine brake and retarder</summary>
          {/* 3-Stage High Performance Engine Brake */}
          <div style={{ marginTop: '16px', borderTop: '1px solid var(--line)', paddingTop: '10px' }}>
            <label htmlFor="engine-brake-stage">
              Engine brake
              <output style={{ float: 'right', color: 'var(--text)' }}>
                {engineBrakeLabels[engineBrakeStage]}
              </output>
            </label>
            <input
              id="engine-brake-stage"
              type="range"
              min="0"
              max="3"
              step="1"
              value={engineBrakeStage}
              onChange={(e) => onSetEngineBrakeStage(Number(e.target.value))}
            />
            <div className="ends">
              <span>0: Off</span>
              <span>1</span>
              <span>2</span>
              <span>3: 340 kW</span>
            </div>
          </div>

          {/* Voith Secondary Water Retarder */}
          <div style={{ marginTop: '12px' }}>
            <label htmlFor="retarder-stage">
              Retarder
              <output style={{ float: 'right', color: 'var(--text)' }}>
                {retarderStage === 0 ? 'Off' : `Stage ${retarderStage} (${Math.round((retarderStage / 5) * 3500)} Nm)`}
              </output>
            </label>
            <input
              id="retarder-stage"
              type="range"
              min="0"
              max="5"
              step="1"
              value={retarderStage}
              onChange={(e) => onSetRetarderStage(Number(e.target.value))}
            />
            <div className="ends">
              <span>0: Off</span>
              <span>1</span>
              <span>2</span>
              <span>3</span>
              <span>4</span>
              <span>5: 3,500 Nm</span>
            </div>
          </div>

          </details>

          <details className="drive-settings">
            <summary>Gears</summary>
            <label htmlFor="drive-auto">Gear control</label>
            <select
              id="drive-auto"
              value={autoGear ? 'auto' : 'manual'}
              onChange={(e) => onSetAutoGear(e.target.value === 'auto')}
            >
              <option value="auto">Automatic</option>
              <option value="manual">Manual</option>
            </select>
            <div className="pair">
              <button id="drive-down" onClick={() => onShiftDrive(-1)}>
                − Gear
              </button>
              <button id="drive-up" onClick={() => onShiftDrive(1)}>
                + Gear
              </button>
            </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', marginTop: '10px' }}>
            <label className="check" style={{ marginTop: '6px' }}>
              <input
                type="checkbox"
                id="ecoroll-toggle"
                checked={ecoRollEnabled}
                onChange={(e) => onSetEcoRollEnabled(e.target.checked)}
              />
              EcoRoll
            </label>

            <label className="check" style={{ marginTop: '6px' }}>
              <input
                type="checkbox"
                id="skip-shift-toggle"
                checked={skipShiftEnabled}
                onChange={(e) => onSetSkipShiftEnabled(e.target.checked)}
              />
              Skip-shifting
            </label>
          </div>

          </details>

          <details className="drive-settings">
            <summary>Time</summary>
            <label htmlFor="sim-rate">Simulation time</label>
            <select
              id="sim-rate"
              value={simRate}
              onChange={(e) => onSetSimRate(Number(e.target.value))}
            >
              <option value="0.25">0.25× · inspect a shift</option>
              <option value="1">1× · real seconds</option>
              <option value="2">2×</option>
              <option value="5">5× · reach cruise sooner</option>
            </select>

            <label htmlFor="shift-stretch">Gear change duration</label>
            <select
              id="shift-stretch"
              disabled={isShifting}
              value={shiftStretch}
              onChange={(e) => onSetShiftStretch(Number(e.target.value))}
            >
              <option value="1">1.42 seconds</option>
              <option value="2">2.84 seconds · teaching</option>
              <option value="3">4.26 seconds</option>
            </select>

          </details>

          <details className="drive-settings">
            <summary>Keyboard and notes</summary>
            <dl className="keys">
              <div><dt>W, S</dt><dd>Accelerator, service brake</dd></div>
              <div><dt>B</dt><dd>Engine brake stage</dd></div>
              <div><dt>R</dt><dd>Retarder stage</dd></div>
              <div><dt>E</dt><dd>EcoRoll on or off</dd></div>
              <div><dt>[ , ]</dt><dd>Shift down, up</dd></div>
            </dl>
            <p className="small">
              Brakes override the accelerator. Changing direction needs a full stop. The truck holds itself on hills.
            </p>
            <p className="small">
              Why 88.9 km/h? Under EU 92/6/EEC law, fuel injection begins tapering 3 km/h before the 90 km/h ceiling. At 88.9 km/h, reduced engine tractive force matches aerodynamic drag + rolling resistance, producing the steady cruise equilibrium.
            </p>
          </details>
        </div>
      )}

      {/* Converter bench controls */}
      {isConverter && (
        <div className="converter-only" style={{ display: 'block' }}>
          <p className="note">Independent torque-converter bench. The truck simulation pauses while this comparison is open.</p>
          <label htmlFor="converter-pump">
            Pump speed <output id="converter-pump-value">{converterPump.toLocaleString()} rpm</output>
          </label>
          <input
            id="converter-pump"
            type="range"
            min="600"
            max="2000"
            step="10"
            value={converterPump}
            onChange={(e) => onSetConverterPump(Number(e.target.value))}
          />

          <label htmlFor="converter-ratio">
            Turbine / pump speed <output id="converter-ratio-value">{converterRatio}%</output>
          </label>
          <input
            id="converter-ratio"
            type="range"
            min="0"
            max="98"
            value={converterRatio}
            disabled={converterLock}
            onChange={(e) => onSetConverterRatio(Number(e.target.value))}
          />

          <label className="check">
            <input
              id="converter-lock"
              type="checkbox"
              checked={converterLock}
              onChange={(e) => onSetConverterLock(e.target.checked)}
            />
            Lock-up clutch
          </label>

          <div className="pair">
            <button id="converter-stall" onClick={onConverterStall}>
              Stall
            </button>
            <button id="converter-couple" onClick={onConverterCouple}>
              Near coupling
            </button>
          </div>
          <p className="small">
            Speed ratio is imposed. Pump torque is held at 900 Nm by the bench. This is a generic converter map, not Actros hardware.
          </p>
        </div>
      )}

      {/* Steady bench controls */}
      {!isConverter && mode === 'bench' && (
        <div className="bench-only truck-only" style={{ display: 'block' }}>
          <label htmlFor="scenario">Steady bench scenario</label>
          <select
            id="scenario"
            disabled={benchDisabled}
            value={benchScenario}
            onChange={(e) => onSelectBenchScenario(e.target.value)}
          >
            <option value="cruise">Cruise · 12th gear</option>
            <option value="low">Low-gear pulling</option>
            <option value="idle">Idle in neutral</option>
            <option value="brake">Engine braking</option>
            <option value="cold">Cold aftertreatment</option>
            <option value="regen">DPF regeneration demo</option>
            <option value="custom">Custom operating point</option>
          </select>

          <label htmlFor="rpm">Engine speed</label>
          <div className="value-line">
            <strong id="rpm-value">{Math.round(benchRpm).toLocaleString()}</strong>
            <span className="unit">rpm</span>
          </div>
          <input
            id="rpm"
            type="range"
            min="600"
            max="2000"
            step="10"
            disabled={benchDisabled}
            value={benchRpm}
            onChange={(e) => onSetBenchRpm(Number(e.target.value))}
          />

          <label htmlFor="load">Torque demand</label>
          <div className="value-line">
            <strong id="load-value">{Math.round(benchLoad)}</strong>
            <span className="unit">%</span>
          </div>
          <input
            id="load"
            type="range"
            min="0"
            max="100"
            disabled={benchDisabled}
            value={benchLoad}
            onChange={(e) => onSetBenchLoad(Number(e.target.value))}
          />

          <label htmlFor="gear">Gear · set operating point</label>
          <select
            id="gear"
            disabled={benchDisabled}
            value={benchGear}
            onChange={(e) => onSetBenchGear(Number(e.target.value))}
          >
            <option value="-2">R2 · −11.673</option>
            <option value="-1">R1 · −14.930</option>
            <option value="0">N · neutral</option>
            {RATIOS.slice(1).map((r, i) => (
              <option key={i + 1} value={i + 1}>
                {i + 1} · {r.toFixed(3)} : 1
              </option>
            ))}
          </select>

          <label className="check">
            <input
              type="checkbox"
              id="clutch"
              disabled={benchDisabled}
              checked={benchClutch}
              onChange={(e) => onSetBenchClutch(e.target.checked)}
            />
            Lock clutch / release
          </label>

          <label className="check">
            <input
              type="checkbox"
              id="brake"
              disabled={benchDisabled}
              checked={benchBrake}
              onChange={(e) => onSetBenchBrake(e.target.checked)}
            />
            Engine brake
          </label>

          <p className="small">
            Bench mode imposes RPM and shaft speeds. Use the clutch lab below for manual slip and shift experiments.
          </p>
        </div>
      )}

      {/* 3D Inspection details */}
      <details className="drive-settings">
        <summary>3D view</summary>
        <label className="check">
          <input
            type="checkbox"
            id="cutaway"
            checked={simState.cutaway}
            onChange={(e) => onUpdateSimState({ cutaway: e.target.checked })}
          />
          Cutaway housings
        </label>
        <label className="check">
          <input
            type="checkbox"
            id="labels"
            checked={simState.labels}
            onChange={(e) => onUpdateSimState({ labels: e.target.checked })}
          />
          Component labels
        </label>

        <label htmlFor="explode">Exploded view</label>
        <input
          id="explode"
          type="range"
          min="0"
          max="100"
          value={simState.explode}
          onChange={(e) => onUpdateSimState({ explode: Number(e.target.value) })}
        />

        <label htmlFor="slow">Rotation slow motion</label>
        <select
          id="slow"
          value={simState.slow}
          onChange={(e) => onUpdateSimState({ slow: Number(e.target.value) })}
        >
          <option value="20">1/20 · fast</option>
          <option value="40">1/40 · normal</option>
          <option value="100">1/100 · inspect valves</option>
          <option value="200">1/200 · stroke by stroke</option>
        </select>

        <label className="check">
          <input
            type="checkbox"
            id="flow"
            checked={simState.flow}
            onChange={(e) => onUpdateSimState({ flow: e.target.checked })}
          />
          Power & exhaust flow
        </label>

        <label htmlFor="turn">Differential speed split</label>
        <input
          type="range"
          id="turn"
          min="-40"
          max="40"
          value={simState.turn}
          onChange={(e) => onUpdateSimState({ turn: Number(e.target.value) })}
        />
        <div className="ends">
          <span>Left</span>
          <span>Straight</span>
          <span>Right</span>
        </div>
      </details>
    </aside>
  );
};
