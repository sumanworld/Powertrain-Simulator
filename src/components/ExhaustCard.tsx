import React from 'react';

interface ExhaustCardProps {
  temp: number;
  soot: number;
  regen: boolean;
  adblue: boolean;
  onSelectStage: (stage: string) => void;
  onColdStart: () => void;
  onWarmSystem: () => void;
  onToggleRegen: () => void;
  onToggleAdBlue: (enabled: boolean) => void;
}

export const ExhaustCard: React.FC<ExhaustCardProps> = ({
  temp,
  soot,
  regen,
  adblue,
  onSelectStage,
  onColdStart,
  onWarmSystem,
  onToggleRegen,
  onToggleAdBlue
}) => {
  const stages: [string, string, string][] = [
    ['turbo', 'Turbo', '#ffb665'],
    ['doc', 'DOC', '#e49b6b'],
    ['dpf', 'DPF', '#bfac91'],
    ['dose', 'AdBlue', '#62d8ee'],
    ['scr', 'SCR', '#b8a0ff'],
    ['asc', 'ASC', '#63dfb0']
  ];

  const scrState =
    temp < 180
      ? 'Cold SCR: conversion is limited; model dosing is inactive.'
      : !adblue
      ? 'AdBlue unavailable: this model cannot sustain SCR NOₓ reduction.'
      : 'Warm SCR + AdBlue: ammonia supports NOₓ conversion into nitrogen and water.';

  const thermalNote = regen
    ? temp > 500
      ? 'Regeneration: soot is oxidizing. Ash would remain.'
      : 'Regeneration demo: raising temperature; soot burn-off starts above the model threshold.'
    : 'Thermal time and soot changes are accelerated for learning.';

  return (
    <section className="card">
      <h3>Follow the exhaust</h3>
      <div className="flow">
        {stages.map(([id, label, col], i) => (
          <React.Fragment key={id}>
            <button
              data-stage={id}
              style={{ '--c': col } as React.CSSProperties}
              onClick={() => onSelectStage(id)}
            >
              {label}
            </button>
            {i < stages.length - 1 && <span>›</span>}
          </React.Fragment>
        ))}
      </div>

      <div className="thermal">
        <div>
          <label>Aftertreatment temperature</label>
          <strong>
            <span id="temp">{Math.round(temp).toLocaleString()}</span> <span className="unit">°C · model</span>
          </strong>
          <div className="bar">
            <i id="temp-bar" style={{ width: `${Math.min(100, (temp / 650) * 100)}%` }} />
          </div>
        </div>
        <div>
          <label>DPF soot storage</label>
          <strong>
            <span id="soot">{Math.round(soot)}</span> <span className="unit">/ 100 · relative</span>
          </strong>
          <div className="bar">
            <i id="soot-bar" style={{ width: `${soot}%` }} />
          </div>
        </div>
      </div>

      <p id="scr-state" className="explain">
        {scrState}
      </p>

      <div className="thermal-actions">
        <button id="cold" onClick={onColdStart}>
          Cold start
        </button>
        <button id="warm" onClick={onWarmSystem}>
          Warm system
        </button>
        <button id="regen" aria-pressed={regen} onClick={onToggleRegen}>
          Regeneration demo
        </button>
        <label className="check">
          <input
            type="checkbox"
            id="adblue"
            checked={adblue}
            onChange={(e) => onToggleAdBlue(e.target.checked)}
          />
          AdBlue available
        </label>
      </div>

      <div className="toast" id="thermal-note">
        {thermalNote}
      </div>
    </section>
  );
};
