import React from 'react';
import { RATIOS } from '../sim/physics';

export interface ShiftJobLike {
  from: number;
  to: number;
  phase: number;
  t: number;
  total?: number;
  phaseProgress?: number;
  phaseTime?: number;
  phaseDuration?: number;
  overallProgress?: number;
  reason?: string;
  startRpm?: number;
  target?: number;
}

interface ShiftTimelineProps {
  job: ShiftJobLike | null;
  phases: Array<[string, number, string?]>;
  currentGear: number;
  engineRpm?: number;
  inputRpm?: number;
  ecoRollActive?: boolean;
  className?: string;
}

export const ShiftTimeline: React.FC<ShiftTimelineProps> = ({
  job,
  phases,
  currentGear,
  engineRpm = 0,
  inputRpm = 0,
  ecoRollActive = false,
  className = ''
}) => {
  const isShifting = !!job;
  const activePhaseIdx = job ? job.phase : -1;
  const phaseProgress = job?.phaseProgress ?? 0;
  const overallProgress = job?.overallProgress ?? 0;

  // Determine if currently in the physical neutral transition (Phases 2 and 3)
  const isNeutralPhase = isShifting && (activePhaseIdx === 2 || activePhaseIdx === 3);
  const isApproachingNeutral = isShifting && activePhaseIdx < 2;
  const isExitingNeutral = isShifting && activePhaseIdx > 3;

  const fromGear = job ? job.from : currentGear;
  const toGear = job ? job.to : currentGear;

  const fromRatio = RATIOS[fromGear] !== undefined ? RATIOS[fromGear].toFixed(2) : '—';
  const toRatio = RATIOS[toGear] !== undefined ? RATIOS[toGear].toFixed(2) : '—';

  return (
    <div className={`shift-sequence-container ${className}`} aria-label="Transmission Shift Animation Sequence">
      {/* 1. Neutral Transition Flow Diagram */}
      <div className="shift-flow-stage">
        {/* Node A: Previous / Current Gear */}
        <div className={`shift-node from-node ${isShifting && activePhaseIdx <= 1 ? 'active-source' : ''}`}>
          <span className="node-eyebrow">
            {isShifting ? 'Old Ratio' : 'Current Ratio'}
          </span>
          <div className="node-badge">
            <span className="gear-symbol">{fromGear === 0 ? 'N' : fromGear < 0 ? 'R' : `G${fromGear}`}</span>
            <span className="gear-ratio">{fromRatio}:1</span>
          </div>
          <span className="node-state">
            {isShifting
              ? activePhaseIdx === 0
                ? 'Unloading torque'
                : activePhaseIdx === 1
                ? 'Releasing clutch'
                : 'Disengaged'
              : 'Dog teeth locked'}
          </span>
        </div>

        {/* Transition Corridor 1: Towards Neutral */}
        <div className={`shift-flow-track ${isApproachingNeutral || isNeutralPhase ? 'flow-active' : ''}`}>
          <div className="track-line" />
          <div className="flow-arrow flow-pulse">
            <svg viewBox="0 0 24 16" width="24" height="16" aria-hidden="true">
              <path d="M2 8h16M13 3l5 5-5 5" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </div>
          <span className="track-label">
            {activePhaseIdx === 1 ? 'Opening' : activePhaseIdx === 2 ? 'Entering N' : ''}
          </span>
        </div>

        {/* Node B: THE CENTRAL NEUTRAL GATE */}
        <div
          className={`neutral-transition-node ${
            isNeutralPhase || ecoRollActive
              ? 'in-neutral glow-pulse'
              : isApproachingNeutral
              ? 'approaching'
              : isExitingNeutral
              ? 'exiting'
              : 'idle'
          }`}
        >
          <div className="neutral-ring">
            <div className="neutral-core">
              <span className="neutral-letter">N</span>
              <span className="neutral-sub">GATE</span>
            </div>
            {(isNeutralPhase || ecoRollActive) && <div className="neutral-ping" />}
          </div>

          <div className="neutral-status-details">
            <div className="neutral-title">
              {ecoRollActive ? (
                <span className="neutral-highlight">EcoRoll · Decoupled in Neutral</span>
              ) : isNeutralPhase ? (
                activePhaseIdx === 2 ? (
                  <span className="neutral-highlight">★ True Neutral · Driveline Decoupled ★</span>
                ) : (
                  <span className="neutral-highlight">★ Neutral Gate · Speed Matching ★</span>
                )
              ) : isApproachingNeutral ? (
                <span>Transitioning to Neutral...</span>
              ) : isExitingNeutral ? (
                <span>Target Ratio Selected (Exiting N)</span>
              ) : (
                <span>Neutral Gate (Standby)</span>
              )}
            </div>

            <div className="neutral-specs">
              <span className="spec-item">
                Dog collar:{' '}
                <strong style={{ color: isNeutralPhase ? 'var(--cyan)' : 'var(--muted)' }}>
                  {isNeutralPhase || ecoRollActive ? 'Centered in Neutral' : isExitingNeutral ? 'Sliding to Target' : 'In Gear'}
                </strong>
              </span>
              <span className="spec-dot">·</span>
              <span className="spec-item">
                Clutch clamp:{' '}
                <strong style={{ color: isNeutralPhase ? 'var(--warn)' : 'var(--muted)' }}>
                  {isNeutralPhase || ecoRollActive ? '0 N (Released)' : isShifting ? 'Moving' : '100% (Clamped)'}
                </strong>
              </span>
              {isNeutralPhase && (
                <>
                  <span className="spec-dot">·</span>
                  <span className="spec-item">
                    Δ RPM:{' '}
                    <strong style={{ color: 'var(--good)' }}>
                      {Math.abs(Math.round(engineRpm - inputRpm))} rpm
                    </strong>
                  </span>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Transition Corridor 2: From Neutral to Target */}
        <div className={`shift-flow-track ${isExitingNeutral ? 'flow-active' : ''}`}>
          <div className="track-line" />
          <div className="flow-arrow flow-pulse">
            <svg viewBox="0 0 24 16" width="24" height="16" aria-hidden="true">
              <path d="M2 8h16M13 3l5 5-5 5" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </div>
          <span className="track-label">
            {activePhaseIdx === 4 ? 'Engaging' : activePhaseIdx >= 5 ? 'Locking' : ''}
          </span>
        </div>

        {/* Node C: Target Gear */}
        <div
          className={`shift-node to-node ${
            isShifting && activePhaseIdx >= 4 ? 'active-target' : ''
          }`}
        >
          <span className="node-eyebrow">
            {isShifting ? 'Target Ratio' : 'Next Possible'}
          </span>
          <div className="node-badge">
            <span className="gear-symbol">{toGear === 0 ? 'N' : toGear < 0 ? 'R' : `G${toGear}`}</span>
            <span className="gear-ratio">{toRatio}:1</span>
          </div>
          <span className="node-state">
            {isShifting
              ? activePhaseIdx === 3
                ? 'Syncing speeds'
                : activePhaseIdx === 4
                ? 'Dog teeth meshing'
                : activePhaseIdx === 5
                ? 'Clamping clutch'
                : 'Torque restored'
              : 'Standby'}
          </span>
        </div>
      </div>

      {/* 2. Master Progress Bar across the sequence */}
      <div className="master-progress-wrapper">
        <div className="master-progress-header">
          <div className="progress-phase-label">
            {isShifting ? (
              <>
                <span className="pulse-indicator-dot" />
                <span>
                  Phase {activePhaseIdx + 1} of {phases.length}:{' '}
                  <strong style={{ color: activePhaseIdx === 2 || activePhaseIdx === 3 ? 'var(--cyan)' : 'var(--text)' }}>
                    {phases[activePhaseIdx]?.[0] || 'Shifting'}
                  </strong>
                  {activePhaseIdx === 2 && ' (Decoupling into Neutral)'}
                  {activePhaseIdx === 3 && ' (Synchronizing in Neutral)'}
                </span>
              </>
            ) : ecoRollActive ? (
              <>
                <span className="pulse-indicator-dot eco" />
                <span style={{ color: 'var(--good)' }}>EcoRoll Active · Vehicle coasting with transmission in Neutral</span>
              </>
            ) : (
              <span>Automated Gearbox Ready · Constant Ratio Transmitting</span>
            )}
          </div>
          <div className="progress-metrics">
            {isShifting && (
              <>
                <span className="sub-time">
                  {job.phaseTime !== undefined && job.phaseDuration !== undefined
                    ? `${job.phaseTime.toFixed(1)}s / ${job.phaseDuration.toFixed(1)}s phase`
                    : ''}
                </span>
                <span className="pct-badge">{Math.round(overallProgress * 100)}%</span>
              </>
            )}
          </div>
        </div>

        <div className="master-progress-track">
          <div
            className="master-progress-bar"
            style={{ width: isShifting ? `${Math.round(overallProgress * 100)}%` : ecoRollActive ? '100%' : '0%' }}
          />
        </div>
      </div>

      {/* 3. The 7 Detailed Phase Indicator Cards */}
      <div className="shift-indicators-grid" role="region" aria-label="Shift phase timeline">
        {phases.map((p, idx) => {
          const isPhaseDone = isShifting && idx < activePhaseIdx;
          const isPhaseCurrent = isShifting && idx === activePhaseIdx;
          const isNeutralCard = idx === 2; // Phase 3: Neutral
          const isMatchCard = idx === 3; // Phase 4: Match speeds in Neutral

          let cardClass = 'phase-card';
          if (isPhaseCurrent) cardClass += ' phase-active';
          else if (isPhaseDone) cardClass += ' phase-done';
          else cardClass += ' phase-waiting';

          if (isNeutralCard) cardClass += ' phase-neutral-marker';
          if (isMatchCard) cardClass += ' phase-match-marker';

          const currentFillPct = isPhaseDone ? 100 : isPhaseCurrent ? Math.min(100, Math.max(0, phaseProgress * 100)) : 0;

          return (
            <div key={idx} className={cardClass}>
              <div className="phase-card-header">
                <span className="phase-num">0{idx + 1}</span>
                <span className="phase-title">{p[0]}</span>
                {isNeutralCard && (
                  <span className="neutral-tag" title="Neutral Dog Disengagement">
                    [N]
                  </span>
                )}
                {isMatchCard && (
                  <span className="sync-tag" title="Speed Sync in Neutral">
                    SYNC
                  </span>
                )}
              </div>

              {p[2] && isPhaseCurrent && (
                <div className="phase-card-desc">
                  {p[2]}
                </div>
              )}

              {/* Smooth Sub-phase fill bar */}
              <div className="phase-card-progress">
                <div
                  className="phase-card-fill"
                  style={{
                    width: `${currentFillPct}%`,
                    transition: isPhaseCurrent ? 'width 0.08s linear' : 'none'
                  }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
