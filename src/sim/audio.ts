// Procedural educational diesel audio, not an OM 471 recording.
export class EngineAudio {
  context: AudioContext | null = null;
  enabled: boolean = false;
  volume: number = 0.3;
  master: GainNode | null = null;
  engine: OscillatorNode | null = null;
  filter: BiquadFilterNode | null = null;
  noise: AudioBufferSourceNode | null = null;
  rattle: GainNode | null = null;
  turbo: OscillatorNode | null = null;
  turboGain: GainNode | null = null;

  async enable() {
    if (!this.context) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) throw new Error('Audio is not supported in this browser.');
      const c = (this.context = new AudioCtx());
      this.master = c.createGain();
      this.master.gain.value = 0;

      const limiter = c.createDynamicsCompressor();
      limiter.threshold.value = -15;
      limiter.ratio.value = 6;
      this.master.connect(limiter);
      limiter.connect(c.destination);

      this.engine = c.createOscillator();
      const re = new Float32Array(25);
      const im = new Float32Array(25);
      for (let i = 1; i < 25; i++) im[i] = 1 / Math.pow(i, 1.15);
      this.engine.setPeriodicWave(c.createPeriodicWave(re, im));

      this.filter = c.createBiquadFilter();
      this.filter.type = 'lowpass';
      this.filter.Q.value = 0.6;
      this.engine.connect(this.filter);
      this.filter.connect(this.master);
      this.engine.start();

      const buffer = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      this.noise = c.createBufferSource();
      this.noise.buffer = buffer;
      this.noise.loop = true;

      const band = c.createBiquadFilter();
      band.type = 'bandpass';
      band.frequency.value = 950;
      band.Q.value = 0.6;
      this.rattle = c.createGain();
      this.rattle.gain.value = 0;
      this.noise.connect(band);
      band.connect(this.rattle);
      this.rattle.connect(this.master);
      this.noise.start();

      this.turbo = c.createOscillator();
      this.turbo.type = 'sine';
      this.turboGain = c.createGain();
      this.turboGain.gain.value = 0;
      this.turbo.connect(this.turboGain);
      this.turboGain.connect(this.master);
      this.turbo.start();
    }
    await this.context.resume();
    this.enabled = true;
  }

  mute() {
    this.enabled = false;
    if (this.context && this.master) {
      this.master.gain.setTargetAtTime(0, this.context.currentTime, 0.035);
    }
  }

  update(rpm: number, load: number, braking: boolean, active: boolean, engineBrakeStage: number = 0) {
    if (!this.context || !this.engine || !this.filter || !this.rattle || !this.turbo || !this.turboGain || !this.master) return;
    const c = this.context;
    const t = c.currentTime;
    const n = Math.max(0, Math.min(2600, Number(rpm) || 0));
    const l = Math.max(0, Math.min(1, Number(load) || 0));

    // Six cylinders / two crank revolutions = three combustion pulses per revolution.
    this.engine.frequency.setTargetAtTime(Math.max(1, n / 20), t, 0.045);
    const brakeBoost = engineBrakeStage > 0 ? engineBrakeStage * 160 : braking ? 350 : 0;
    this.filter.frequency.setTargetAtTime(200 + n * 0.35 + l * 850 + brakeBoost, t, 0.08);

    const rattleBoost = engineBrakeStage > 0 ? engineBrakeStage * 0.09 : braking ? 0.18 : 0;
    this.rattle.gain.setTargetAtTime(0.035 + l * 0.12 + rattleBoost, t, 0.06);

    this.turbo.frequency.setTargetAtTime(550 + n * 0.45 + l * 1300, t, 0.2);
    this.turboGain.gain.setTargetAtTime(l * l * 0.045, t, 0.2);

    const auxBrakeAudible = engineBrakeStage > 0 ? 0.08 * engineBrakeStage : braking ? 0.06 : 0;
    this.master.gain.setTargetAtTime(
      this.enabled && active && n > 0 ? this.volume * (0.15 + l * 0.22 + auxBrakeAudible) : 0,
      t,
      0.04
    );
  }
}
