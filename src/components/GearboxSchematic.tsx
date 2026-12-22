import React, { useRef, useState } from 'react';
import { MODEL, SYNC, SyncState } from '../sim/physics';
import {
  ActuationCounters,
  GearboxSnapshot,
  STAGE_RATIOS,
  SelectorStatus,
  ShiftJobView,
  gearboxSnapshot,
  groupsForGear,
  planShift,
  shaftSpeeds
} from '../sim/gearbox';

interface GearboxSchematicProps {
  mode: 'drive' | 'bench';
  gear: number;
  job: ShiftJobView | null;
  clamp: number;
  clutchMode: 'Open' | 'Locked' | 'Slipping';
  engineRpm: number;
  inputRpm: number;
  outputRpm: number;
  transmitted: number;
  retarderStage: number;
  ecoRollActive?: boolean;
  counters?: ActuationCounters;
  /** Drive mode only: pause at every shift phase (teaching aid). */
  stepThrough?: boolean;
  onSetStepThrough?: (on: boolean) => void;
  pausedAtPhase?: boolean;
  onNextPhase?: () => void;
  /** Drive mode: live speed match while the box is in neutral, and its target input speed. */
  sync?: SyncState | null;
  syncTarget?: number;
  lastSync?: (SyncState & { from: number; to: number }) | null;
  csBrakeEnabled?: boolean;
  onToggleCsBrake?: (on: boolean) => void;
}

const n0 = (v: number) => Math.round(v).toLocaleString('en-US');

const STATUS_TEXT: Record<SelectorStatus, string> = {
  engaged: 'Engaged',
  neutral: 'Collar to N',
  synchronising: 'Matching speed',
  engaging: 'Collar sliding in'
};
const STATUS_COLOR: Record<SelectorStatus, string> = {
  engaged: 'var(--good)',
  neutral: 'var(--warn)',
  synchronising: 'var(--cyan)',
  engaging: 'var(--gearbox)'
};

// Layout of the SVG (viewBox 0 0 1000 330)
const Y = 120; // power-line baseline
const LANE = 30;
const GROUPS = {
  splitter: { x: 262, w: 160, lanes: ['L', 'H'] as const, title: 'Splitter', sub: 'front · 2 ratios' },
  main: { x: 450, w: 180, lanes: [1, 2, 3, 'R'] as const, title: 'Main box', sub: 'countershaft · dog clutches' },
  range: { x: 658, w: 160, lanes: ['L', 'H'] as const, title: 'Range group', sub: 'rear planetary' }
};

function laneY(count: number, idx: number) {
  return Y - ((count - 1) * LANE) / 2 + idx * LANE;
}

export const GearboxSchematic: React.FC<GearboxSchematicProps> = ({
  mode,
  gear,
  job,
  clamp,
  clutchMode,
  engineRpm,
  inputRpm,
  outputRpm,
  transmitted,
  retarderStage,
  ecoRollActive = false,
  counters,
  stepThrough,
  onSetStepThrough,
  pausedAtPhase,
  onNextPhase,
  sync,
  syncTarget,
  lastSync,
  csBrakeEnabled,
  onToggleCsBrake
}) => {
  const [preview, setPreview] = useState<number | null>(null);
  const previewing = preview !== null && !job;

  // Not memoised: the drive simulator mutates its shift job in place, so phase changes keep the same object identity.
  const snap: GearboxSnapshot = previewing ? gearboxSnapshot(preview!, null) : gearboxSnapshot(ecoRollActive ? 0 : gear, job);
  const speeds = shaftSpeeds(inputRpm, outputRpm, snap);
  const shown = snap.shown;

  // Torque path: clutch must transmit and every group must be engaged.
  const groupsEngaged = !!shown && shown.splitter !== 'N' && shown.main !== 'N' && shown.range !== 'N';
  const clutchCarries = clamp > 0.5;
  const live = previewing || (groupsEngaged && clutchCarries && Math.abs(transmitted) > 1);
  const overrun = !previewing && transmitted < -1;
  const flowColor = overrun ? 'var(--warn)' : 'var(--good)';

  const r = shown
    ? {
        splitter: shown.splitter === 'N' ? 0 : STAGE_RATIOS.splitter[shown.splitter],
        main: shown.main === 'N' ? 0 : STAGE_RATIOS.main[String(shown.main)],
        range: shown.range === 'N' ? 0 : STAGE_RATIOS.range[shown.range]
      }
    : { splitter: 0, main: 0, range: 0 };
  const T = previewing ? 1000 : transmitted;
  const torqueAt = {
    input: T,
    split: T * (r.splitter || 0),
    main: T * (r.splitter * r.main || 0),
    out: T * (r.splitter * r.main * r.range || 0)
  };

  const pathFor = (key: keyof typeof GROUPS) => {
    const gdef = GROUPS[key];
    const lanes = gdef.lanes as readonly (string | number)[];
    const pos = shown ? shown[key] : 'N';
    const idx = lanes.indexOf(pos as string | number);
    return { idx, y: idx < 0 ? Y : laneY(lanes.length, idx) };
  };

  // Build the power line as segments; broken where a group is in neutral.
  const segs: { d: string; on: boolean }[] = [];
  const sp = pathFor('splitter');
  const mn = pathFor('main');
  const rg = pathFor('range');
  const G = GROUPS;
  const clutchOn = previewing || clutchCarries;
  segs.push({ d: `M 60 ${Y} L 190 ${Y}`, on: true }); // engine → clutch (engine side always turns)
  segs.push({ d: `M 222 ${Y} L ${G.splitter.x} ${Y}`, on: clutchOn });
  const through = (x: number, w: number, y: number) => `M ${x} ${Y} L ${x + 18} ${y} L ${x + w - 18} ${y} L ${x + w} ${Y}`;
  if (sp.idx >= 0) segs.push({ d: through(G.splitter.x, G.splitter.w, sp.y), on: clutchOn });
  segs.push({ d: `M ${G.splitter.x + G.splitter.w} ${Y} L ${G.main.x} ${Y}`, on: clutchOn && sp.idx >= 0 });
  if (mn.idx >= 0) segs.push({ d: through(G.main.x, G.main.w, mn.y), on: clutchOn && sp.idx >= 0 });
  // Output side is always turned by the wheels, so from the range group onward it moves with the truck.
  segs.push({ d: `M ${G.main.x + G.main.w} ${Y} L ${G.range.x} ${Y}`, on: true });
  if (rg.idx >= 0) segs.push({ d: through(G.range.x, G.range.w, rg.y), on: true });
  segs.push({ d: `M ${G.range.x + G.range.w} ${Y} L 975 ${Y}`, on: true });

  const plan = snap.plan ?? (previewing && preview !== gear && gear > 0 && preview! > 0 ? planShift(gear, preview!) : null);

  const actuator = (cx: number, status: SelectorStatus, label: string, text?: string, colorOverride?: string, rodOverride?: number) => {
    const color = colorOverride ?? STATUS_COLOR[status];
    const rod = rodOverride ?? (status === 'engaged' ? 18 : status === 'neutral' ? 0 : 9);
    return (
      <g transform={`translate(${cx - 34} 236)`}>
        <rect x="0" y="0" width="52" height="20" rx="4" fill="#132331" stroke={status === 'engaged' ? '#3d566c' : color} />
        <rect x={6 + rod * 0.6} y="3" width="6" height="14" fill={color} />
        <line x1={12 + rod * 0.6} y1="10" x2="68" y2="10" stroke={color} strokeWidth="3" />
        <text x="26" y="36" textAnchor="middle" className="gbx-small" fill={color}>
          {text ?? STATUS_TEXT[status]}
        </text>
        <text x="26" y="50" textAnchor="middle" className="gbx-tiny">
          {label}
        </text>
      </g>
    );
  };

  const groupBox = (key: keyof typeof GROUPS) => {
    const gdef = GROUPS[key];
    const lanes = gdef.lanes as readonly (string | number)[];
    const pos = shown ? shown[key] : 'N';
    const sel = snap.selector[key];
    const moving = plan?.moves[key];
    const ratios = STAGE_RATIOS[key] as Record<string, number>;
    return (
      <g key={key}>
        <rect
          x={gdef.x}
          y={Y - 78}
          width={gdef.w}
          height={156}
          rx="8"
          fill="#111d2a"
          stroke={job && (moving || sel !== 'engaged') ? STATUS_COLOR[sel] : 'var(--line)'}
          strokeWidth={job && (moving || sel !== 'engaged') ? 2 : 1}
        />
        <text x={gdef.x + gdef.w / 2} y={Y - 88} textAnchor="middle" className="gbx-title">
          {gdef.title}
        </text>
        {key !== 'main' && (
          <text x={gdef.x + gdef.w / 2} y={Y + 96} textAnchor="middle" className="gbx-tiny">
            {gdef.sub}
          </text>
        )}
        {lanes.map((lane, i) => {
          const y = laneY(lanes.length, i);
          const active = pos === lane;
          const label = key === 'main' ? (lane === 'R' ? 'Rev' : `${lane}`) : lane === 'L' ? 'Low' : 'High';
          return (
            <g key={String(lane)}>
              <rect
                x={gdef.x + 22}
                y={y - 10}
                width={gdef.w - 44}
                height={20}
                rx="10"
                fill={active ? '#173d38' : '#16222f'}
                stroke={active ? 'var(--good)' : 'var(--line)'}
              />
              <text x={gdef.x + 30} y={y + 4} className="gbx-lane" fill={active ? '#c2ffe6' : 'var(--muted)'}>
                {label}
              </text>
              <text x={gdef.x + gdef.w - 30} y={y + 4} textAnchor="end" className="gbx-lane" fill={active ? '#c2ffe6' : 'var(--muted)'}>
                ×{ratios[String(lane)].toFixed(3)}
              </text>
            </g>
          );
        })}
        {pos === 'N' && (
          <text x={gdef.x + gdef.w / 2} y={Y + 72} textAnchor="middle" className="gbx-small" fill="var(--warn)">
            N · collar centred
          </text>
        )}
      </g>
    );
  };

  const retOn = retarderStage > 0 && !previewing;
  const clutchGap = 3 + (1 - clamp / 100) * 10;
  const clutchColor = clutchMode === 'Locked' ? 'var(--good)' : clutchMode === 'Slipping' ? 'var(--warn)' : '#8ea3b5';

  const matrixCols: { main: 1 | 2 | 3; split: 'L' | 'H' }[] = [
    { main: 1, split: 'L' },
    { main: 1, split: 'H' },
    { main: 2, split: 'L' },
    { main: 2, split: 'H' },
    { main: 3, split: 'L' },
    { main: 3, split: 'H' }
  ];
  const targetGear = job ? job.to : null;
  const fromGear = job ? job.from : null;

  return (
    <section className="card gearbox-card" aria-label="PowerShift 3 gear groups and power flow">
      <div className="lab-heading">
        <div>
          <h3>Gear groups and power flow</h3>
        </div>
        <div className="gbx-head-tools">
          {stepThrough !== undefined && onSetStepThrough && (
            <label className="check gbx-step">
              <input type="checkbox" checked={stepThrough} onChange={(e) => onSetStepThrough(e.target.checked)} />
              Pause at each shift phase
            </label>
          )}
          {pausedAtPhase && onNextPhase && (
            <button className="primary" onClick={onNextPhase}>
              Next phase ▸
            </button>
          )}
        <span className="gbx-status" data-live={live ? 'on' : 'off'}>
          {previewing
            ? `Previewing gear ${preview} path`
            : job
            ? `Shift ${job.from} → ${job.to} · ${snap.phaseName}`
            : ecoRollActive
            ? 'EcoRoll · main box in neutral'
            : gear === 0
            ? 'Neutral · no torque path'
            : live
            ? overrun
              ? `Gear ${gear} · wheels drive engine`
              : `Gear ${gear} · engine drives wheels`
            : `Gear ${gear} · torque path open`}
        </span>
        </div>
      </div>

      <div className="gbx-svg-wrap">
        <svg viewBox="0 0 1000 330" role="img" aria-label="Schematic of clutch, splitter, main box and range group with the active torque path">
          {/* Shafts / power line */}
          {segs.map((s, i) => (
            <path key={'b' + i} d={s.d} fill="none" stroke="#2b3f50" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" />
          ))}
          {segs.map((s, i) => (
            <path
              key={'f' + i}
              d={s.d}
              fill="none"
              stroke={s.on && live ? flowColor : s.on ? '#56707f' : 'transparent'}
              strokeWidth="3"
              strokeLinecap="round"
              strokeLinejoin="round"
              className={s.on && live ? (overrun ? 'gbx-flow gbx-reverse' : 'gbx-flow') : ''}
            />
          ))}

          {/* Engine */}
          <g>
            <rect x="10" y={Y - 40} width="60" height="80" rx="8" fill="#1c2a37" stroke="#4b6273" />
            <text x="40" y={Y - 4} textAnchor="middle" className="gbx-title">OM 471</text>
            <text x="40" y={Y + 14} textAnchor="middle" className="gbx-small">{n0(engineRpm)} rpm</text>
            {snap.engineSpeedUp && (
              <text x="40" y={Y + 60} textAnchor="middle" className="gbx-small" fill="var(--cyan)">
                ▲ speed-up
              </text>
            )}
          </g>

          {/* Clutch */}
          <g>
            <text x="206" y={Y - 88} textAnchor="middle" className="gbx-title">Dry clutch</text>
            <rect x={196 - clutchGap} y={Y - 52} width="8" height="104" rx="3" fill="#7f8f9c" />
            <rect x={208 + clutchGap} y={Y - 46} width="8" height="92" rx="3" fill={clutchColor} />
            <text x="206" y={Y + 72} textAnchor="middle" className="gbx-small" fill={clutchColor}>
              {previewing ? 'Assumed locked' : `${clutchMode} · ${Math.round(clamp)}%`}
            </text>
            <text x="206" y={Y + 88} textAnchor="middle" className="gbx-tiny">
              Δ {n0(Math.abs(engineRpm - inputRpm))} rpm slip
            </text>
          </g>

          {groupBox('splitter')}
          {groupBox('main')}
          {groupBox('range')}

          {/* Countershaft brake under the main box */}
          <g transform={`translate(${G.main.x + G.main.w / 2 - 65} 206)`}>
            <rect width="130" height="20" rx="4" fill={snap.countershaftBrake ? 'var(--sel-bg)' : '#131f2b'} stroke={snap.countershaftBrake ? 'var(--cyan)' : 'var(--line)'} />
            <text x="65" y="14" textAnchor="middle" className="gbx-tiny" fill={snap.countershaftBrake ? 'var(--sel-text)' : undefined}>
              Countershaft brake{snap.countershaftBrake ? ' ON' : ''}
            </text>
          </g>

          {/* Output + retarder */}
          <g>
            <rect x="842" y={Y - 34} width="56" height="68" rx="8" fill={retOn ? '#3d2a1a' : '#151f2a'} stroke={retOn ? 'var(--warn)' : 'var(--line)'} />
            <text x="870" y={Y - 6} textAnchor="middle" className="gbx-tiny" fill={retOn ? 'var(--warn)' : undefined}>Retarder</text>
            <text x="870" y={Y + 10} textAnchor="middle" className="gbx-tiny" fill={retOn ? 'var(--warn)' : undefined}>
              {retOn ? `stage ${retarderStage}` : 'off'}
            </text>
            <text x="870" y={Y - 88} textAnchor="middle" className="gbx-title">Output</text>
            <text x="945" y={Y - 14} textAnchor="middle" className="gbx-small">prop shaft</text>
            <text x="945" y={Y + 26} textAnchor="middle" className="gbx-small">{n0(speeds.output)} rpm</text>
          </g>

          {/* Pneumatic actuators (gearshift module) */}
          <text x="10" y="250" className="gbx-tiny">Air cylinders:</text>
          {actuator(206, 'engaged', 'clutch actuator', clamp > 99 ? 'Clamped' : clamp < 1 ? 'Released' : 'Clamping', clamp > 99 ? 'var(--good)' : clamp < 1 ? 'var(--warn)' : 'var(--gearbox)', 18 * (clamp / 100))}
          {actuator(G.splitter.x + G.splitter.w / 2, snap.selector.splitter, 'splitter cylinder')}
          {actuator(G.main.x + G.main.w / 2, snap.selector.main, 'main-box cylinders')}
          {actuator(G.range.x + G.range.w / 2, snap.selector.range, 'range cylinder')}

          {/* Shaft speed and torque strip */}
          <g className="gbx-tiny">
            <text x={G.splitter.x - 40} y="312" textAnchor="middle">input {n0(speeds.input)} rpm</text>
            <text x={(G.splitter.x + G.splitter.w + G.main.x) / 2} y="312" textAnchor="middle">c/shaft {n0(speeds.countershaft)}</text>
            <text x={(G.main.x + G.main.w + G.range.x) / 2} y="312" textAnchor="middle">main shaft {n0(speeds.mainshaft)}</text>
            <text x={G.range.x + G.range.w + 18} y="312" textAnchor="middle">output {n0(speeds.output)}</text>
            <text x={G.splitter.x - 40} y="326" textAnchor="middle" fill="var(--muted)">{n0(torqueAt.input)} Nm</text>
            <text x={(G.splitter.x + G.splitter.w + G.main.x) / 2} y="326" textAnchor="middle" fill="var(--muted)">{n0(torqueAt.split)} Nm</text>
            <text x={(G.main.x + G.main.w + G.range.x) / 2} y="326" textAnchor="middle" fill="var(--muted)">{n0(torqueAt.main)} Nm</text>
            <text x={G.range.x + G.range.w + 18} y="326" textAnchor="middle" fill="var(--muted)">{n0(torqueAt.out)} Nm</text>
          </g>
        </svg>
      </div>

      {mode === 'drive' && onToggleCsBrake && (
        <SpeedMatchPanel
          sync={job && (job.phase === 2 || job.phase === 3) ? sync ?? null : null}
          phase={job?.phase ?? -1}
          inputRpm={inputRpm}
          target={syncTarget ?? 0}
          countershaftRpm={speeds.countershaft}
          splitterRatio={inputRpm > 1 ? inputRpm / Math.max(speeds.countershaft, 1) : 1}
          lastSync={lastSync ?? null}
          csBrakeEnabled={csBrakeEnabled ?? true}
          onToggleCsBrake={onToggleCsBrake}
        />
      )}

      <p className="explain gbx-explain">
        {previewing
          ? `Gear ${preview} = splitter ${groupsForGear(preview!)!.splitter === 'L' ? 'low' : 'high'} × main ${groupsForGear(preview!)!.main} × range ${
              groupsForGear(preview!)!.range === 'L' ? 'low' : 'high'
            }. Torque values show what 1,000 Nm at the clutch becomes at each shaft (losses ignored).${plan ? ' From the current gear: ' + plan.summary : ''}`
          : job && plan
          ? `${plan.summary} ${
              plan.syncMethod === 'countershaft-brake'
                ? 'Upshift: the main-box collar goes to neutral so the countershaft spins free, and the countershaft brake pulls it and the input shaft down to the new speed.'
                : 'Downshift: the main-box collar goes to neutral and the clutch closes briefly so the engine can raise the input shaft and countershaft before the collar slides in.'
            } There are no synchronisers in the main box; the control unit matches speeds electronically.`
          : 'Power enters through the clutch, is split (low/high), stepped down in the main box (1/2/3), then multiplied again by the range planetary (low for gears 1–6, high for 7–12). Click a gear below to trace its path.'}
      </p>

      <div className="gbx-matrix" role="grid" aria-label="Twelve gears as splitter × main × range">
        <div className="gbx-mrow gbx-mhead">
          <span />
          {[1, 2, 3].map((m) => (
            <span key={m} className="gbx-mspan">Main {m}</span>
          ))}
        </div>
        <div className="gbx-mrow gbx-mhead">
          <span />
          {matrixCols.map((c, i) => (
            <span key={i}>Split {c.split === 'L' ? 'low' : 'high'}</span>
          ))}
        </div>
        {(['L', 'H'] as const).map((range) => (
          <div key={range} className="gbx-mrow">
            <span className="gbx-mlabel">Range {range === 'L' ? 'low ×4.40' : 'high ×1.00'}</span>
            {matrixCols.map((c) => {
              const g = (range === 'L' ? 0 : 6) + (c.main - 1) * 2 + (c.split === 'L' ? 1 : 2);
              const cls = [
                'gbx-cell',
                g === (previewing ? preview : gear) && !job ? 'is-current' : '',
                g === fromGear ? 'is-from' : '',
                g === targetGear ? 'is-target' : ''
              ].join(' ');
              return (
                <button
                  key={g}
                  className={cls}
                  onClick={() => setPreview(preview === g ? null : g)}
                  disabled={!!job}
                  aria-pressed={preview === g}
                  title={`Preview the power path in gear ${g}`}
                >
                  {g}
                  <small>{(STAGE_RATIOS.splitter[c.split] * STAGE_RATIOS.main[c.main] * STAGE_RATIOS.range[range]).toFixed(2)}</small>
                </button>
              );
            })}
          </div>
        ))}
      </div>

      <div className="gbx-foot">
        {previewing && (
          <button onClick={() => setPreview(null)} className="primary">
            Back to live gear
          </button>
        )}
        <span className="small">
          Final drive {MODEL.finalDrive} : 1 follows the output. Stage ratios are factored from the catalogue gear ratios; internal layout is
          explanatory, not production geometry.
        </span>
      </div>

      {mode === 'drive' && counters && (
        <div className="gbx-counters" aria-label="Actuation counters for this drive">
          <span>
            Shifts <b>{counters.shifts}</b>
          </span>
          <span>
            Splitter moves <b>{counters.splitterMoves}</b>
          </span>
          <span>
            Main-box moves <b>{counters.mainMoves}</b>
          </span>
          <span>
            Range changes <b>{counters.rangeMoves}</b>
          </span>
          <span>
            Countershaft-brake uses <b>{counters.countershaftBrakeApplications}</b>
          </span>
          <span>
            Clutch engagements <b>{counters.clutchEngagements}</b>
          </span>
          <span>
            Dog clashes <b>{counters.dogClashes}</b>
          </span>
          <small>Events the transmission control sees during this drive. Not a health score.</small>
        </div>
      )}
    </section>
  );
};

const METHOD_TEXT: Record<SyncState['method'], string> = {
  'countershaft-brake': 'countershaft brake',
  'engine-speed-up': 'engine speed-up through the clutch',
  'drag-only': 'shaft drag only (brake off)'
};

/**
 * Countershaft close-up and the speed match that replaces synchronisers.
 * The gap gauge shows input speed minus the target (output speed × new ratio):
 * green = close enough for the dog teeth to slide in, amber = they would clash.
 */
const SpeedMatchPanel: React.FC<{
  sync: SyncState | null;
  phase: number;
  inputRpm: number;
  target: number;
  countershaftRpm: number;
  splitterRatio: number;
  lastSync: (SyncState & { from: number; to: number }) | null;
  csBrakeEnabled: boolean;
  onToggleCsBrake: (on: boolean) => void;
}> = ({ sync, phase, inputRpm, target, countershaftRpm, splitterRatio, lastSync, csBrakeEnabled, onToggleCsBrake }) => {
  const active = !!sync;
  const gap = active ? inputRpm - target : 0;
  const span = 800; // gauge covers ±800 rpm
  const px = (rpm: number) => 200 + (Math.max(-span, Math.min(span, rpm)) / span) * 180;
  const brakeOn = !!sync?.brakeOn;
  const assistOn = !!sync?.assistOn;
  const gapColor = Math.abs(gap) <= SYNC.aim ? 'var(--good)' : Math.abs(gap) <= SYNC.clash ? 'var(--warn)' : 'var(--warn)';
  // Spin markers turn with shaft speed (slowed 20×) so you can see the countershaft slow down.
  const spinRef = useRef({ last: 0, input: 0, cs: 0 });
  const now = typeof performance !== 'undefined' ? performance.now() / 1000 : 0;
  const sr = spinRef.current;
  const dt = sr.last ? Math.min(0.1, now - sr.last) : 0;
  sr.last = now;
  sr.input = (sr.input + (inputRpm / 60) * 360 * dt * 0.05) % 360;
  sr.cs = (sr.cs + (countershaftRpm / 60) * 360 * dt * 0.05) % 360;
  const spin = (rpm: number) => (rpm === inputRpm ? sr.input : sr.cs);

  let status: string;
  if (!active) {
    status = lastSync
      ? lastSync.clashed
        ? `Last shift ${lastSync.from} → ${lastSync.to}: the ${METHOD_TEXT[lastSync.method]} left ${Math.round(Math.abs(lastSync.mismatch ?? 0))} rpm after ${lastSync.time.toFixed(2)} s, so the dog teeth clashed before engaging.`
        : `Last shift ${lastSync.from} → ${lastSync.to}: a ${Math.round(Math.abs(lastSync.startInput - lastSync.startTarget))} rpm gap was closed in ${lastSync.time.toFixed(2)} s by the ${METHOD_TEXT[lastSync.method]}${
            lastSync.brakeKJ > 0 ? `, turning ${lastSync.brakeKJ.toFixed(1)} kJ into heat in the brake` : ''
          }.`
      : 'Shift to watch the input shaft and countershaft being brought to the new gear’s speed.';
  } else if (phase === 2) {
    status = 'Box in neutral: the input shaft and countershaft now spin free of both engine and wheels.';
  } else {
    status = brakeOn
      ? 'Countershaft brake ON: it slows the countershaft and, through the splitter gears, the input shaft.'
      : assistOn
      ? 'Clutch closed briefly in neutral: the engine, held just above the target, pulls the input shaft up.'
      : sync!.method === 'drag-only'
      ? 'No countershaft brake: only oil and bearing drag slow the shafts, so the truck waits without drive.'
      : 'Released just before the match so the shaft does not undershoot.';
  }

  return (
    <div className="gbx-sync" aria-label="Countershaft and speed matching">
      <div className="gbx-sync-head">
        <strong>Countershaft and speed matching</strong>
        <label className="check">
          <input type="checkbox" checked={csBrakeEnabled} onChange={(e) => onToggleCsBrake(e.target.checked)} />
          Countershaft brake working
        </label>
      </div>
      <svg viewBox="0 0 400 120" className="gbx-sync-svg" role="img" aria-label="Input shaft, splitter gear pair, countershaft and brake">
        {/* input shaft */}
        <line x1="10" y1="30" x2="170" y2="30" stroke="#8fa3b3" strokeWidth="6" strokeLinecap="round" />
        <text x="178" y="34" className="gbx-tiny">input shaft · {n0(inputRpm)} rpm</text>
        {/* splitter pair */}
        <g transform={`translate(120 30) rotate(${spin(inputRpm)})`}>
          <circle r="16" fill="#1b2c3a" stroke="#c9d5de" strokeWidth="2" strokeDasharray="4 3" />
          <line x1="0" y1="-16" x2="0" y2="16" stroke="#c9d5de" />
        </g>
        <g transform={`translate(120 72) rotate(${-spin(countershaftRpm)})`}>
          <circle r="22" fill="#2a2414" stroke="#e2c27a" strokeWidth="2" strokeDasharray="5 3" />
          <line x1="0" y1="-22" x2="0" y2="22" stroke="#e2c27a" />
        </g>
        <text x="148" y="56" className="gbx-tiny">splitter pair ×{splitterRatio.toFixed(3)}</text>
        {/* countershaft */}
        <line x1="40" y1="72" x2="340" y2="72" stroke="#e2c27a" strokeWidth="7" strokeLinecap="round" />
        {[200, 250, 300].map((x, i) => (
          <g key={x} transform={`translate(${x} 72) rotate(${-spin(countershaftRpm)})`}>
            <circle r={14 - i * 2} fill="#2a2414" stroke="#b99a58" strokeDasharray="3 3" />
          </g>
        ))}
        <text x="250" y="104" textAnchor="middle" className="gbx-tiny">countershaft · {n0(countershaftRpm)} rpm</text>
        {/* brake at the front end */}
        <rect x="24" y="56" width="22" height="32" rx="4" fill={brakeOn ? 'var(--sel-bg)' : '#131f2b'} stroke={brakeOn ? 'var(--cyan)' : 'var(--line)'} strokeWidth={brakeOn ? 2 : 1} />
        <text x="35" y="104" textAnchor="middle" className="gbx-tiny" fill={brakeOn ? 'var(--sel-text)' : csBrakeEnabled ? undefined : 'var(--warn)'}>
          {csBrakeEnabled ? (brakeOn ? 'brake ON' : 'brake') : 'brake off'}
        </text>
      </svg>

      <div className="gbx-gap" aria-label="Speed gap to the new gear">
        <svg viewBox="0 -8 400 56" className="gbx-sync-svg">
          <rect x={px(-SYNC.clash)} y="14" width={px(SYNC.clash) - px(-SYNC.clash)} height="14" fill="#3a3018" />
          <rect x={px(-SYNC.aim)} y="14" width={px(SYNC.aim) - px(-SYNC.aim)} height="14" fill="#1d4a3c" />
          <line x1="20" y1="21" x2="380" y2="21" stroke="var(--line)" />
          <line x1="200" y1="8" x2="200" y2="34" stroke="var(--good)" />
          <text x="20" y="44" className="gbx-tiny">input too slow −{span}</text>
          <text x="380" y="44" textAnchor="end" className="gbx-tiny">+{span} input too fast</text>
          <text x="200" y="6" textAnchor="middle" className="gbx-tiny">target {active ? n0(target) : '—'} rpm</text>
          {active && <circle cx={px(gap)} cy="21" r="7" fill={gapColor} />}
        </svg>
        <span className="gbx-gap-read" style={{ color: active ? gapColor : undefined }}>
          {active ? `${gap >= 0 ? '+' : '−'}${n0(Math.abs(gap))} rpm · ${sync!.time.toFixed(2)} s` : 'idle'}
        </span>
      </div>
      <p className="small gbx-sync-note">{status}</p>
      <p className="small gbx-sync-note">
        The countershaft carries the gears that mesh with the main-box gears; the brake acts on it and, through the splitter pair, on
        the input shaft. Green band: within {SYNC.aim} rpm, the collar can slide in. Amber: above {SYNC.clash} rpm the dog teeth would clash. The
        gauge is the speed gap between the free input side and output speed × new ratio. Values are illustrative.
      </p>
    </div>
  );
};
