import React from 'react';

interface SoundBarProps {
  audioEnabled: boolean;
  audioVolume: number;
  audioStatus: string;
  onToggleAudio: () => void;
  onChangeVolume: (volume: number) => void;
}

export const SoundBar: React.FC<SoundBarProps> = ({
  audioEnabled,
  audioVolume,
  audioStatus,
  onToggleAudio,
  onChangeVolume
}) => {
  return (
    <section className="soundbar" aria-label="Engine sound">
      <button
        id="audio-toggle"
        className="primary"
        aria-pressed={audioEnabled}
        onClick={onToggleAudio}
      >
        {audioEnabled ? 'Mute engine sound' : 'Enable engine sound'}
      </button>
      <label htmlFor="audio-volume">
        Volume <output id="audio-volume-value">{audioVolume}%</output>
      </label>
      <input
        id="audio-volume"
        type="range"
        min="0"
        max="100"
        value={audioVolume}
        onChange={(e) => onChangeVolume(Number(e.target.value))}
      />
      <span id="audio-status" role="status">
        {audioStatus}
      </span>
      <small>
        Synthesized diesel · RPM, load, shift rev changes and engine braking · not an OM 471 recording
      </small>
    </section>
  );
};
