import React from 'react';

interface ModeBarProps {
  mode: 'drive' | 'bench';
  onSetMode: (mode: 'drive' | 'bench') => void;
  onOpenResearch: () => void;
}

export const ModeBar: React.FC<ModeBarProps> = ({ mode, onSetMode, onOpenResearch }) => {
  return (
    <div className="modebar">
      <button
        id="mode-drive"
        aria-pressed={mode === 'drive'}
        onClick={() => onSetMode('drive')}
      >
        Drive the truck
      </button>
      <button
        id="mode-bench"
        aria-pressed={mode === 'bench'}
        onClick={() => onSetMode('bench')}
      >
        Clutch test bench
      </button>
      <p>OM 471 / G 211-12 AMT · automatic clutch and shifts · educational control model</p>
      <a
        href="#research"
        id="research-link"
        onClick={(e) => {
          e.preventDefault();
          onOpenResearch();
        }}
      >
        Research & model guide ↓
      </a>
    </div>
  );
};
