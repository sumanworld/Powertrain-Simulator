import React, { useEffect, useRef } from 'react';
import { PART, UI } from '../palette';
import { DRIVE_PHASES, DriveShiftJob, ShiftEvent, TracePoint, limit } from '../sim/physics';
import { ShiftTimeline } from './ShiftTimeline';

interface DecisionPanelProps {
  job: DriveShiftJob | null;
  gear: number;
  clutchMode: string;
  reason: string;
  downThreshold: number;
  upThreshold: number;
  targetSpeed: number | null;
  clutchTorque: number;
  force: number;
  road: number;
  trace: TracePoint[];
  events: ShiftEvent[];
  driveTime: number;
  topTorqueActive: boolean;
  ecoRollActive: boolean;
  fuelL100km: number;
  fuelLph: number;
  bsfc: number;
  onInspectShift: () => void;
  onExportCsv: () => void;
}

const SHIFT_NOTES = [
  'Torque is ramped down to unload the gearbox. The selected ratio is still carrying rotation.',
  'Clamp is released. Watch the pressure plate and the falling transmitted torque.',
  'The old ratio is out. Output speed follows road motion while clutch torque is zero.',
  'The free input shaft is brought to output RPM × target ratio. Upshift: the countershaft brake slows it. Downshift: the engine speeds it up. The main box has no synchronisers.',
  'The target ratio is selected at matched shaft speed. The clutch remains open.',
  'Clamping rises. Any remaining mismatch transfers energy as clutch heat.',
  'Engine torque is restored through the new ratio.'
];

export const DecisionPanel: React.FC<DecisionPanelProps> = ({
  job,
  gear,
  clutchMode,
  reason,
  downThreshold,
  upThreshold,
  targetSpeed,
  clutchTorque,
  force,
  road,
  trace,
  events,
  driveTime,
  topTorqueActive,
  ecoRollActive,
  fuelL100km,
  fuelLph,
  bsfc,
  onInspectShift,
  onExportCsv
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const ca = canvasRef.current;
    if (!ca) return;
    const w = ca.getBoundingClientRect().width || 640;
    const h = 245;
    const d = Math.min(window.devicePixelRatio || 1, 2);
    if (ca.width !== Math.round(w * d) || ca.height !== h * d) {
      ca.width = Math.round(w * d);
      ca.height = h * d;
    }
    const cx = ca.getContext('2d');
    if (!cx) return;

    cx.setTransform(d, 0, 0, d, 0, 0);
    cx.clearRect(0, 0, w, h);
    const end = Math.max(60, driveTime);
    const start = end - 60;
    const x = (t: number) => 42 + ((t - start) / 60) * (w - 50);
    cx.font = '11px system-ui';
    cx.textAlign = 'left';

    const rows: {
      top: number;
      bottom: number;
      min: number;
      max: number;
      label: string;
      series: [keyof TracePoint, string][];
    }[] = [
      {
        top: 15,
        bottom: 78,
        min: 0,
        max: 2400,
        label: 'RPM · 0–2,400',
        series: [
          ['rpm', PART.engine],
          ['input', PART.gearbox]
        ]
      },
      {
        top: 97,
        bottom: 152,
        min: 0,
        max: 110,
        label: 'km/h · 0–110',
        series: [['speed', PART.axle]]
      },
      {
        top: 172,
        bottom: 220,
        min: -1600,
        max: 2800,
        label: 'Nm · −1,600–2,800',
        series: [['torque', PART.clutch]]
      }
    ];

    for (const row of rows) {
      cx.fillStyle = UI.muted;
      cx.fillText(row.label, 43, row.top - 4);
      cx.strokeStyle = UI.line;
      cx.beginPath();
      cx.moveTo(42, row.bottom);
      cx.lineTo(w - 8, row.bottom);
      cx.stroke();

      for (const [key, col] of row.series) {
        cx.strokeStyle = col;
        cx.lineWidth = 1.8;
        cx.beginPath();
        let began = false;
        for (const p of trace) {
          if (p.t < start) continue;
          const val = Number(p[key]);
          const y = row.bottom - limit((val - row.min) / (row.max - row.min), 0, 1) * (row.bottom - row.top);
          if (!began) {
            cx.moveTo(x(p.t), y);
            began = true;
          } else {
            cx.lineTo(x(p.t), y);
          }
        }
        cx.stroke();
      }
    }

    cx.fillStyle = UI.muted;
    cx.fillText(Math.round(start) + ' s', 42, 239);
    cx.textAlign = 'right';
    cx.fillText(Math.round(end) + ' s · last 60 simulation seconds', w - 8, 239);
  }, [trace, driveTime]);

  const decisionTitle = job
    ? `Gear ${job.from} → ${job.to} · ${DRIVE_PHASES[job.phase][0]}`
    : ecoRollActive
    ? 'EcoRoll Active · Kinetic Downhill Coasting'
    : topTorqueActive
    ? `Gear ${gear} · Top Torque (+200 Nm)`
    : `Gear ${gear === 0 ? 'N' : gear < 0 ? 'R' : gear} · ${clutchMode}`;

  const phaseNote = job
    ? SHIFT_NOTES[job.phase]
    : ecoRollActive
    ? 'Predictive Powertrain Control (PPC) detected momentum on descent: transmission disengaged to neutral and engine returned to 600 RPM idle, saving up to 5% fuel.'
    : 'Controller thresholds depend on effective accelerator demand, grade, and selected Driving Program. Dwell, speed matching, skip-shift heuristics, and Top Torque assist each decision.';

  return (
    <section className="card drive-only truck-only decision-panel" aria-label="Automatic shift reasoning" style={{ display: 'block' }}>
      <div className="lab-heading">
        <div>
          <h3 id="decision-title">{decisionTitle}</h3>
        </div>
        <button id="inspect-shift" onClick={onInspectShift}>
          Inspect transmission
        </button>
      </div>

      <p id="drive-reason" className="decision-reason" role="status">
        {reason}
      </p>

      <ShiftTimeline
        job={job}
        phases={DRIVE_PHASES.map((p, idx) => [p[0], p[1], SHIFT_NOTES[idx]])}
        currentGear={gear}
        engineRpm={trace.length > 0 ? trace[trace.length - 1].rpm : 0}
        inputRpm={trace.length > 0 ? trace[trace.length - 1].input : 0}
        ecoRollActive={ecoRollActive}
      />

      <div className="decision-values">
        <div>
          <label>Downshift below</label>
          <strong id="down-threshold">{Math.round(downThreshold).toLocaleString()}</strong>
          <small>rpm</small>
        </div>
        <div>
          <label>Upshift above</label>
          <strong id="up-threshold">{Math.round(upThreshold).toLocaleString()}</strong>
          <small>rpm</small>
        </div>
        <div>
          <label>Next ratio requires</label>
          <strong id="target-speed">{targetSpeed !== null ? Math.round(targetSpeed).toLocaleString() : '—'}</strong>
          <small>rpm</small>
        </div>
        <div>
          <label>Clutch torque</label>
          <strong id="drive-clutch-torque">{Math.round(clutchTorque).toLocaleString()}</strong>
          <small>Nm</small>
        </div>
        <div>
          <label>Fuel economy</label>
          <strong id="fuel-rate" style={{ color: 'var(--text)' }}>
            {fuelL100km.toFixed(1)}
          </strong>
          <small>L/100km ({bsfc ? `${Math.round(bsfc)} g/kWh` : `${fuelLph.toFixed(1)} L/h`})</small>
        </div>
      </div>

      <div className="drive-analysis">
        <div>
          <canvas
            id="drive-trace"
            ref={canvasRef}
            aria-label="Recent engine and input RPM, road speed, and transmitted clutch torque"
          />
          <p className="small">
            <span style={{ color: PART.engine }}>Engine</span> /{' '}
            <span style={{ color: PART.gearbox }}>input RPM</span> ·{' '}
            <span style={{ color: PART.axle }}>speed</span> ·{' '}
            <span style={{ color: PART.clutch }}>clutch torque</span>. Notice the momentary torque interruption during shifts.
          </p>
        </div>

        <div>
          <h4>Shift event log</h4>
          <ol id="drive-log" className="drive-log">
            {events.length > 0 ? (
              events.map((e, idx) => (
                <li key={idx}>
                  <time>{e.time.toFixed(1)} s </time>
                  {e.text}
                </li>
              ))
            ) : (
              <li>Shifts will appear here. Try the launch or kickdown experiment.</li>
            )}
          </ol>
          <button id="export-trace" onClick={onExportCsv}>
            Download trace CSV
          </button>
        </div>
      </div>

      <p className="small" id="drive-phase-note">
        {phaseNote}
      </p>
    </section>
  );
};
