import React, { useEffect, useRef } from 'react';
import { VIEW_TITLES } from '../data/info';
import { ConverterResult, limit } from '../sim/physics';
import { CalculatedValues } from '../types';

interface Stage3DProps {
  view: string;
  mode: 'drive' | 'bench';
  running: boolean;
  calc: CalculatedValues;
  driveTime: number;
  driveRate: number;
  driveAccel: number;
  driveGear: number;
  driveBrake: number;
  engineBrake: boolean;
  engineBrakeStage: number;
  retarderStage: number;
  driveThrottle: number;
  driveJob: { to: number } | null;
  driveAuto: boolean;
  driveProgram: string;
  rpm: number;
  converterRes: ConverterResult;
  flowStatus: string;
  gearStatus: string;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onHome: () => void;
  onMountCanvases: (sceneCanvas: HTMLCanvasElement, labelsCanvas: HTMLCanvasElement) => void;
}

export const Stage3D: React.FC<Stage3DProps> = ({
  view,
  mode,
  running,
  calc,
  driveTime,
  driveRate,
  driveAccel,
  driveGear,
  driveBrake,
  engineBrake,
  engineBrakeStage,
  retarderStage,
  driveThrottle,
  driveJob,
  driveAuto,
  driveProgram,
  rpm,
  converterRes,
  flowStatus,
  gearStatus,
  onZoomIn,
  onZoomOut,
  onHome,
  onMountCanvases
}) => {
  const sceneCanvasRef = useRef<HTMLCanvasElement>(null);
  const labelsCanvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (sceneCanvasRef.current && labelsCanvasRef.current) {
      onMountCanvases(sceneCanvasRef.current, labelsCanvasRef.current);
    }
  }, [onMountCanvases]);

  const viewMeta = VIEW_TITLES[view] || {
    title: 'From combustion to the road',
    subtitle: '4×2 layout · front at left · exposed mechanical path'
  };

  const isConverter = view === 'converter';

  // Gauge calculations
  const speedVal = Math.abs(calc.speed);
  const speedMax = 120;
  const speedAngle = -130 + 260 * limit(speedVal / speedMax, 0, 1);

  const rpmVal = rpm;
  const rpmMax = 2400;
  const rpmAngle = -130 + 260 * limit(rpmVal / rpmMax, 0, 1);

  // Speed Gauge elements
  const pt = (v: number, r: number, max: number) => {
    const a = ((-130 + (260 * v) / max) * Math.PI) / 180;
    return [125 + Math.sin(a) * r, 98 - Math.cos(a) * r];
  };

  const arcPath = (a: number, b: number, r: number, max: number) => {
    const p1 = pt(a, r, max);
    const p2 = pt(b, r, max);
    return `M${p1[0]},${p1[1]} A${r},${r} 0 ${(260 * (b - a)) / max > 180 ? 1 : 0} 1 ${p2[0]},${p2[1]}`;
  };

  const renderGaugeTicks = (max: number, step: number) => {
    const ticks: React.ReactNode[] = [];
    for (let v = 0; v <= max; v += step / 2) {
      const isMajor = v % step === 0;
      const pA = pt(v, 79, max);
      const pB = pt(v, isMajor ? 69 : 74, max);
      const pText = pt(v, 57, max);
      ticks.push(
        <path
          key={`tick-${v}`}
          d={`M${pA[0]},${pA[1]} L${pB[0]},${pB[1]}`}
          stroke={isMajor ? 'var(--text)' : 'var(--muted)'}
          strokeWidth="1.5"
        />
      );
      if (isMajor) {
        ticks.push(
          <text
            key={`txt-${v}`}
            x={pText[0]}
            y={pText[1] + 3}
            textAnchor="middle"
            fill="var(--muted)"
            fontSize="14"
          >
            {max === 2400 ? v / 1000 : v}
          </text>
        );
      }
    }
    return ticks;
  };

  const brakeStatusText =
    driveBrake > 0.02
      ? `Service brake ${Math.round(driveBrake * 100)}%`
      : retarderStage > 0
      ? `Retarder Stage ${retarderStage} (${Math.round((retarderStage / 5) * 3500)} Nm)`
      : engineBrakeStage > 0
      ? `Engine Brake Stage ${engineBrakeStage}`
      : engineBrake && driveThrottle < 0.02
      ? 'Engine brake'
      : 'Brakes released';

  return (
    <section className="stage" aria-label="Interactive 3D powertrain">
      <div className="view-head">
        <div>
          <h2 id="view-title">{viewMeta.title}</h2>
          <p id="view-subtitle">{viewMeta.subtitle}</p>
        </div>
        <div className="view-buttons">
          <button id="zoom-in" aria-label="Zoom in" onClick={onZoomIn}>
            +
          </button>
          <button id="zoom-out" aria-label="Zoom out" onClick={onZoomOut}>
            −
          </button>
          <button id="home" aria-label="Reset camera" onClick={onHome}>
            ↺
          </button>
        </div>
      </div>

      {/* Cockpit in Drive Mode */}
      {!isConverter && mode === 'drive' && (
        <div className="drive-only truck-only" style={{ display: 'block' }}>
          <div className="cockpit" aria-label="Driving dashboard">
            <div className="gauge" id="speed-gauge">
              <svg viewBox="0 0 250 166" role="img" aria-label="km/h">
                <path d={arcPath(0, 120, 87, 120)} fill="none" stroke="var(--line)" strokeWidth="5" />
                {renderGaugeTicks(120, 20)}
                <g transform={`rotate(${speedAngle} 125 98)`}>
                  <path d="M122 108 L125 22 L128 108 Z" fill="var(--text)" />
                  <circle cx="125" cy="98" r="6" fill="var(--text)" />
                </g>
                <text x="125" y="137" textAnchor="middle" fill="var(--text)" fontSize="23">
                  {speedVal.toFixed(1)}
                </text>
                <text x="125" y="158" textAnchor="middle" fill="var(--muted)" fontSize="13" letterSpacing="1">
                  km/h
                </text>
              </svg>
            </div>

            <div className="dash-center">
              <div className="dash-mode" id="dash-target">
                {driveJob ? `→ ${driveJob.to}` : driveAuto ? `AUTO · ${driveProgram.toUpperCase()}` : 'MANUAL'}
              </div>
              <div className="gear-big" id="dash-gear">
                {driveGear === 0 ? 'N' : driveGear < 0 ? 'R' : driveGear}
              </div>
              <div className="dash-small" id="dash-clutch">
                {calc.ecoRollActive ? (
                  <span style={{ color: 'var(--good)', fontWeight: 600 }}>ECOROLL</span>
                ) : (
                  <span style={calc.mode === 'Slipping' ? { color: 'var(--warn)', fontWeight: 600 } : undefined}>{calc.mode}</span>
                )}
              </div>
              <div className="dash-small">
                <strong id="dash-power">{Math.round(calc.power)} kW</strong>
              </div>
              {calc.topTorqueActive && (
                <div
                  style={{
                    fontSize: '13px',
                    color: 'var(--text)',
                    border: '1px solid var(--line)',
                    background: 'var(--panel)',
                    borderRadius: '3px',
                    marginTop: '3px',
                    padding: '1px 3px'
                  }}
                >
                  TOP TORQUE
                </div>
              )}
              {calc.isGovernorActive && (
                <div
                  style={{
                    fontSize: '13px',
                    color: 'var(--text)',
                    border: '1px solid var(--line)',
                    background: 'var(--raised)',
                    borderRadius: '3px',
                    marginTop: '3px',
                    padding: '1px 3px'
                  }}
                >
                  SPEED GOV ({calc.speedLimit} km/h)
                </div>
              )}
            </div>

            <div className="gauge" id="rpm-gauge">
              <svg viewBox="0 0 250 166" role="img" aria-label="rpm × 1,000">
                <path d={arcPath(0, 2400, 87, 2400)} fill="none" stroke="var(--line)" strokeWidth="5" />
                <path d={arcPath(1000, 1500, 87, 2400)} fill="none" stroke="var(--good)" strokeWidth="5" />
                <path d={arcPath(2000, 2400, 87, 2400)} fill="none" stroke="var(--bad)" strokeWidth="5" />
                {renderGaugeTicks(2400, 400)}
                <g transform={`rotate(${rpmAngle} 125 98)`}>
                  <path d="M122 108 L125 22 L128 108 Z" fill="var(--text)" />
                  <circle cx="125" cy="98" r="6" fill="var(--text)" />
                </g>
                <text x="125" y="137" textAnchor="middle" fill="var(--text)" fontSize="23">
                  {Math.round(rpmVal)}
                </text>
                <text x="125" y="158" textAnchor="middle" fill="var(--muted)" fontSize="13" letterSpacing="1">
                  rpm × 1,000
                </text>
              </svg>
            </div>
          </div>

          <div className="dashboard-foot">
            <span id="dash-time">
              {driveTime.toFixed(1)} s · {driveRate}×
            </span>
            <b id="dash-accel">{driveAccel.toFixed(2)} m/s²</b>
            <span id="dash-brake">{brakeStatusText}</span>
            <span style={{ color: 'var(--text)' }}>
              {Math.abs(calc.speed) > 3 && `${calc.fuelL100km.toFixed(1)} l/100 km, `}
              {calc.fuelLph.toFixed(1)} l/h
            </span>
          </div>
        </div>
      )}

      {/* Converter Readouts in Converter View */}
      {isConverter && (
        <div className="converter-only converter-card" style={{ display: 'block' }}>
          <h3>Generic converter comparison · not the G 211-12</h3>
          <div className="converter-readouts">
            <div>
              <label>Turbine RPM</label>
              <strong id="tc-turbine">{Math.round(converterRes.turbineRpm)}</strong>
            </div>
            <div>
              <label>Torque multiplication</label>
              <strong id="tc-multiply">{converterRes.tr.toFixed(2)}×</strong>
            </div>
            <div>
              <label>Efficiency</label>
              <strong id="tc-efficiency">{Math.round(converterRes.efficiency * 100)}%</strong>
            </div>
            <div>
              <label>Fluid power loss</label>
              <strong id="tc-heat">{converterRes.heat.toFixed(1)} kW</strong>
            </div>
          </div>
          <p id="tc-explain">
            {converterRes.locked
              ? 'Lock-up: a friction clutch mechanically joins pump and turbine. This ideal bench assumes no lock-up loss; engage/release is instantaneous.'
              : `${converterRes.stator}. Pump 900 Nm → turbine ${Math.round(
                  converterRes.turbineTorque
                )} Nm. More torque at lower speed does not create power. Fluid loss becomes heat.`}
          </p>
        </div>
      )}

      {/* 3D Canvas Container */}
      <div className="canvas-wrap">
        <canvas
          id="scene"
          ref={sceneCanvasRef}
          tabIndex={0}
          aria-label="Rotatable 3D powertrain. Drag to orbit, scroll or pinch to zoom. Arrow keys orbit, plus and minus zoom. Use the view buttons to inspect each subsystem."
        />
        <canvas id="labels-layer" ref={labelsCanvasRef} aria-hidden="true" />
      </div>

      <div className="statusbar">
        <span id="flow-status">{(!running ? 'Paused · ' : '') + flowStatus}</span>
        <span className="canvas-hint">Drag to turn, scroll to zoom, click a part</span>
        <span id="gear-status">{gearStatus}</span>
      </div>
    </section>
  );
};
