import React, { useEffect, useRef } from 'react';
import { BenchShiftJob, CalculatedValues, ClutchHeatPoint } from '../types';
import { DriveShiftJob } from '../sim/physics';
import { ShiftTimeline } from './ShiftTimeline';

interface ClutchLabProps {
  mode: 'drive' | 'bench';
  calc: CalculatedValues;
  engineRpm: number;
  clutchEnergy: number;
  clamp: number;
  onSetClamp: (clamp: number) => void;
  inputRpm: number;
  onSetInputRpm: (rpm: number) => void;
  onEngage: () => void;
  onRelease: () => void;
  onSlipDemo: () => void;
  shiftJob: BenchShiftJob | null;
  driveJob?: DriveShiftJob | null;
  clutchJob: unknown | null;
  onShiftDown: () => void;
  onShiftUp: () => void;
  onShiftDemo: () => void;
  onCancelShift: () => void;
  labMessage: string;
  gear: number;
  heatHistory: ClutchHeatPoint[];
  disabled: boolean;
}

const PHASES: [string, number, string][] = [
  ['Unload', 0.9, 'Reduce engine torque before moving the selector.'],
  ['Release', 0.9, 'Actuator releases clamp force; the disc can rotate separately.'],
  ['Neutral', 0.7, 'Disconnect the previous ratio; output speed is held by the test bench.'],
  ['Match speeds', 2, 'Match input speed to output RPM × the target ratio. The AMT speed-control process is illustrated.'],
  ['Select gear', 0.9, 'Engage the target ratio only after speed matching.'],
  ['Re-engage', 1.4, 'Restore clamp force with the shafts at matching speed.'],
  ['Restore torque', 0.8, 'Ramp drive torque back in through the selected ratio.']
];

export const ClutchLab: React.FC<ClutchLabProps> = ({
  mode,
  calc,
  engineRpm,
  clutchEnergy,
  clamp,
  onSetClamp,
  inputRpm,
  onSetInputRpm,
  onEngage,
  onRelease,
  onSlipDemo,
  shiftJob,
  driveJob,
  clutchJob,
  onShiftDown,
  onShiftUp,
  onShiftDemo,
  onCancelShift,
  labMessage,
  gear,
  heatHistory,
  disabled
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const ca = canvasRef.current;
    if (!ca) return;
    const r = ca.getBoundingClientRect();
    const w = r.width || 600;
    const h = 150;
    const d = Math.min(window.devicePixelRatio || 1, 2);
    if (ca.width !== Math.round(w * d) || ca.height !== h * d) {
      ca.width = Math.round(w * d);
      ca.height = h * d;
    }
    const cx = ca.getContext('2d');
    if (!cx) return;

    cx.setTransform(d, 0, 0, d, 0, 0);
    cx.clearRect(0, 0, w, h);
    cx.font = '12px system-ui';
    cx.textAlign = 'left';

    for (const rVal of [0, 1000, 2000]) {
      const y = 126 - (rVal / 2000) * 96;
      cx.strokeStyle = '#2c4050';
      cx.beginPath();
      cx.moveTo(40, y);
      cx.lineTo(w - 8, y);
      cx.stroke();
      cx.fillStyle = '#a7bdcc';
      cx.fillText(String(rVal), 0, y + 4);
    }

    const seriesList: [keyof ClutchHeatPoint, string][] = [
      ['engine', '#74def0'],
      ['input', '#ffbd74']
    ];

    for (const [key, col] of seriesList) {
      cx.strokeStyle = col;
      cx.lineWidth = 2;
      cx.beginPath();
      heatHistory.forEach((p, i) => {
        const x = 40 + (i / 179) * (w - 48);
        const y = 126 - (Number(p[key]) / 2000) * 96;
        if (i === 0) cx.moveTo(x, y);
        else cx.lineTo(x, y);
      });
      cx.stroke();
    }

    cx.fillStyle = '#a7bdcc';
    cx.fillText('RPM · rolling history · pause freezes the trace', 40, 146);
  }, [heatHistory]);

  const n = (v: number, d = 0) => v.toLocaleString('en-US', { maximumFractionDigits: d, minimumFractionDigits: d });

  const currentJob = shiftJob || (driveJob ? {
    from: driveJob.from,
    to: driveJob.to,
    phase: driveJob.phase,
    t: driveJob.t,
    phaseProgress: driveJob.phaseProgress,
    phaseTime: driveJob.phaseTime,
    phaseDuration: driveJob.phaseDuration,
    overallProgress: driveJob.overallProgress,
    reason: driveJob.reason,
    startRpm: engineRpm,
    target: calc.input
  } : null);

  const isShiftActive = !!shiftJob || !!clutchJob || !!driveJob;
  const shiftStageText = currentJob
    ? PHASES[currentJob.phase]?.[0] || 'Shifting'
    : clutchJob
    ? 'Matching clutch speeds'
    : 'Ready';
  const shiftDescText = currentJob
    ? PHASES[currentJob.phase]?.[2] || 'Transitioning ratio'
    : 'Use Shift up/down, or run the 6 → 7 example. Timings are slowed for instruction.';

  return (
    <section className="card clutch-lab" aria-label="Clutch and gear-change laboratory">
      <div className="lab-heading">
        <div>
          <p className="eyebrow">Clutch & gear-change lab</p>
          <h3>See the coupling. Follow the torque.</h3>
        </div>
        <span id="clutch-mode" data-mode={calc.mode}>
          {calc.mode}
        </span>
      </div>

      <div className="lab-grid">
        {mode === 'bench' && (
          <div>
            <div className="lab-actions">
              <button id="engage-clutch" disabled={disabled} onClick={onEngage}>
                Engage / match speeds
              </button>
              <button id="release-clutch" disabled={disabled} onClick={onRelease}>
                Disengage
              </button>
              <button id="slip-demo" className="primary" disabled={disabled} onClick={onSlipDemo}>
                Slip demo
              </button>
            </div>

            <label htmlFor="clamp">
              Clamp-force command <strong id="clamp-value">{n(calc.clamp)}%</strong>
            </label>
            <input
              type="range"
              id="clamp"
              min="0"
              max="100"
              step="1"
              value={clamp}
              disabled={disabled}
              onChange={(e) => onSetClamp(Number(e.target.value))}
            />
            <div className="ends">
              <span>Released</span>
              <span>Maximum clamp</span>
            </div>
            <p className="small" id="lab-capacity">
              Clamp {n((28000 * calc.clamp) / 100)} N · illustrative capacity {n(calc.capacity)} Nm
            </p>

            <label htmlFor="input-rpm">
              Gearbox input speed · test bench{' '}
              <strong id="input-rpm-value">{n(calc.input)} rpm</strong>
            </label>
            <input
              type="range"
              id="input-rpm"
              min="0"
              max="2000"
              step="10"
              value={inputRpm}
              disabled={disabled}
              onChange={(e) => onSetInputRpm(Number(e.target.value))}
            />
            <p className="small">
              These controls impose two shaft speeds and a clamping capacity. Sustained slip is maintained by an illustrative external test bench; road acceleration and clutch inertia are not solved.
            </p>
          </div>
        )}

        <div>
          <div className="lab-readouts">
            <div>
              <label>Flywheel</label>
              <strong id="lab-engine">{n(engineRpm)}</strong>
              <small>rpm</small>
            </div>
            <div>
              <label>Friction disc</label>
              <strong id="lab-input">{n(calc.input)}</strong>
              <small>rpm</small>
            </div>
            <div>
              <label>Speed difference</label>
              <strong id="lab-slip">{n(Math.abs(calc.delta))}</strong>
              <small>rpm</small>
            </div>
            <div>
              <label>Transmitted torque</label>
              <strong id="lab-torque">{n(calc.transmitted)}</strong>
              <small>Nm</small>
            </div>
            <div>
              <label>Slip heating</label>
              <strong id="lab-heat">{n(calc.heat, 1)}</strong>
              <small>kW</small>
            </div>
            <div>
              <label>Accumulated heat</label>
              <strong id="lab-energy">{n(clutchEnergy, 1)}</strong>
              <small>kJ · model</small>
            </div>
          </div>

          <canvas id="clutch-trace" ref={canvasRef} aria-label="Rolling trace of flywheel and gearbox input RPM" />
          <div className="small">
            <span style={{ color: '#74def0' }}>Cyan: flywheel</span> ·{' '}
            <span style={{ color: '#ffbd74' }}>Amber: friction disc / gearbox input</span>
          </div>
        </div>
      </div>

      <p className="note" id="lab-message" role="status">
        {labMessage}
      </p>
      <div className="equation" id="lab-equation">
        Slip heat = |T × ΔRPM| / 9,549.3 = {n(calc.heat, 1)} kW
      </div>
      <p id="lab-balance" className="small">
        Clutch power in {n(calc.clutchInPower, 1)} kW − gearbox power {n(calc.clutchOutPower, 1)} kW = heat {n(calc.heat, 1)} kW.
      </p>

      {(mode === 'bench' || isShiftActive) && (
        <div className="shift-box">
          <div className="lab-heading">
            <div>
              <p className="eyebrow">PowerShift 3 G 211-12 AMT Shifting</p>
              <h3>
                Gear-change sequence <span id="shift-stage">{shiftStageText}</span>
              </h3>
            </div>
            {mode === 'bench' && (
              <div className="lab-actions">
                <button id="shift-down" disabled={isShiftActive || gear <= 1} onClick={onShiftDown}>
                  Shift down
                </button>
                <button id="shift-up" disabled={isShiftActive || gear < 1 || gear >= 12} onClick={onShiftUp}>
                  Shift up
                </button>
                <button id="shift-demo" disabled={isShiftActive} onClick={onShiftDemo}>
                  Demo: 6 → 7
                </button>
                <button id="cancel-shift" disabled={!isShiftActive} onClick={onCancelShift}>
                  Cancel sequence
                </button>
              </div>
            )}
          </div>

          <ShiftTimeline
            job={currentJob}
            phases={PHASES}
            currentGear={gear}
            engineRpm={engineRpm}
            inputRpm={calc.input}
            ecoRollActive={calc.ecoRollActive}
          />

          <p id="shift-description" className="explain">
            {shiftDescText}
          </p>
          <p className="small">
            The G 211-12 automated manual transmission (AMT) uses pneumatic shift cylinders and an automated dry clutch. The controller unloads engine torque, releases clamp pressure, shifts the dog sleeve into neutral to decouple ratios, synchronizes shaft speeds, meshes target dogs, and re-engages clamp force smoothly.
          </p>
        </div>
      )}

      <details className="clutch-reading">
        <summary>How the clutch parts work — and what slip means</summary>
        <div className="lab-grid">
          <div>
            <h4>Engaged / locked</h4>
            <p>
              The diaphragm spring loads the pressure plate. The friction disc is clamped between pressure plate and flywheel. The disc hub drives the splined gearbox input shaft. All three rotate at the same speed; static friction transmits torque with essentially no interface slip heating.
            </p>
            <h4>Disengaged / released</h4>
            <p>
              The actuator operates the release bearing and spring mechanism, unloading the pressure plate. The engine and gearbox can rotate independently. An open clutch transmits no torque in this model, even if the speed difference is large. PowerShift automates actuation; the controls here are teaching controls, not a driver clutch pedal.
            </p>
          </div>
          <div>
            <h4>Slipping / partial engagement</h4>
            <p>
              The disc and flywheel touch while rotating at different speeds. Friction transfers torque and converts mechanical energy into heat. A brief controlled slip helps take up drive; sustained slip adds heat and wear. Less clamping lowers torque capacity, but does not by itself define a slip percentage.
            </p>
            <h4>Inside the assembly</h4>
            <p>
              The flywheel and clutch cover are engine-side parts. The pressure plate rotates with them while moving axially. The disc is gearbox-side; its damper springs soften torsional oscillations. The release actuator is fixed to the housing. The pictured push-type diaphragm release, damper layout, dimensions and exaggerated travel are generic teaching geometry, not a verified Actros clutch part.
            </p>
          </div>
        </div>
        <h4>What changes during a shift?</h4>
        <p>
          At unchanged output speed, gearbox input RPM must equal output RPM × selected ratio. Upshifts therefore require lower input RPM, and downshifts higher RPM. The torque is unloaded, the current ratio released, speeds matched, the next ratio selected, and coupling and torque restored. This demonstration uses a deliberate clutch-release sequence; real AMT shift strategies can vary.
        </p>
      </details>
    </section>
  );
};
