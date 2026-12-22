import React from 'react';

const VIEWS: { id: string; label: string; color?: string }[] = [
  { id: 'overview', label: 'Whole truck' },
  { id: 'engine', label: 'Engine', color: 'var(--engine)' },
  { id: 'clutch', label: 'Clutch', color: 'var(--clutch)' },
  { id: 'transmission', label: 'Gearbox', color: 'var(--gearbox)' },
  { id: 'drivetrain', label: 'Axle', color: 'var(--axle)' },
  { id: 'exhaust', label: 'Exhaust', color: 'var(--exhaust)' },
  { id: 'converter', label: 'Torque converter' }
];

interface SimBarProps {
  mode: 'drive' | 'bench';
  onSetMode: (mode: 'drive' | 'bench') => void;
  view: string;
  onSelectView: (view: string) => void;
  audioEnabled: boolean;
  audioVolume: number;
  audioStatus: string;
  onToggleAudio: () => void;
  onChangeVolume: (volume: number) => void;
}

/** One bar above the simulator: what to do, what to look at, and sound. */
export const SimBar: React.FC<SimBarProps> = (p) => (
  <div className="simbar">
    <div className="simbar-mode" role="group" aria-label="Mode">
      <button id="mode-drive" aria-pressed={p.mode === 'drive'} onClick={() => p.onSetMode('drive')}>
        Drive
      </button>
      <button id="mode-bench" aria-pressed={p.mode === 'bench'} onClick={() => p.onSetMode('bench')}>
        Test bench
      </button>
    </div>
    <nav className="simbar-views" aria-label="Parts to look at">
      {VIEWS.map((v) => (
        <button key={v.id} data-view={v.id} aria-pressed={p.view === v.id} onClick={() => p.onSelectView(v.id)}>
          {v.color && <i aria-hidden="true" style={{ '--c': v.color } as React.CSSProperties} />}
          {v.label}
        </button>
      ))}
    </nav>
    <div className="simbar-sound">
      {p.audioEnabled && <input id="audio-volume" type="range" min="0" max="100" aria-label="Volume" value={p.audioVolume} onChange={(e) => p.onChangeVolume(Number(e.target.value))} />}
      <button id="audio-toggle" aria-pressed={p.audioEnabled} title={p.audioStatus} onClick={p.onToggleAudio}>
        <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <path d="M3 8v4h3l4 3.5v-11L6 8z" fill="currentColor" />
          {p.audioEnabled ? <path d="M13 7.5a3.5 3.5 0 0 1 0 5M15.2 5a7 7 0 0 1 0 10" /> : <path d="M13.5 8l4 4m0-4l-4 4" />}
        </svg>
        {p.audioEnabled ? 'Sound on' : 'Sound off'}
      </button>
    </div>
  </div>
);
