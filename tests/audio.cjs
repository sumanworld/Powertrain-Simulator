'use strict';
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');

function parameter() {
  return { value: 0, setTargetAtTime(value) {
    assert(Number.isFinite(value), 'Audio parameters must remain finite');
    this.value = value;
  }};
}
class AudioContextMock {
  static instances = 0;
  constructor() {
    AudioContextMock.instances++;
    this.sampleRate = 8000;
    this.currentTime = 0;
    this.destination = {};
  }
  createGain() { return { gain: parameter(), connect() {} }; }
  createDynamicsCompressor() { return { threshold: parameter(), ratio: parameter(), connect() {} }; }
  createOscillator() { return { frequency: parameter(), connect() {}, setPeriodicWave() {}, start() {} }; }
  createBiquadFilter() { return { frequency: parameter(), Q: parameter(), connect() {} }; }
  createPeriodicWave() { return {}; }
  createBuffer(_, size) { return { getChannelData: () => new Float32Array(size) }; }
  createBufferSource() { return { connect() {}, start() {} }; }
  async resume() { if (this.rejectResume) throw Error('Blocked'); }
}
const elements = new Map();
function $(id) {
  if (!elements.has(id)) elements.set(id, {
    value: '30', attributes: {}, setAttribute(k, v) { this.attributes[k] = v; }
  });
  return elements.get(id);
}
const listeners = {};
const sandbox = {
  $, window: { AudioContext: AudioContextMock, addEventListener(k, f) { listeners[k] = f; } },
  document: { hidden: false, addEventListener(k, f) { listeners[k] = f; } }
};
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(path.join(__dirname, '../js/audio.js'), 'utf8'), sandbox);
const audio = vm.runInContext('engineAudio', sandbox);
(async () => {
  assert.equal(AudioContextMock.instances, 0, 'No audio before a user gesture');
  audio.update(600, 0, false, true); // Safe before activation.
  await $('audio-toggle').onclick();
  assert.equal(audio.enabled, true);
  assert.equal($('audio-toggle').attributes['aria-pressed'], 'true');
  audio.update(600, 0, false, true);
  assert.equal(audio.engine.frequency.value, 30);
  const idleGain = audio.master.gain.value;
  audio.update(1800, 1, false, true);
  assert.equal(audio.engine.frequency.value, 90);
  assert(audio.master.gain.value > idleGain);
  audio.update(1200, .5, false, true);
  assert.equal(audio.engine.frequency.value, 60, 'Upshift pitch drops with RPM');
  const rattle = audio.rattle.gain.value;
  audio.update(1200, .5, true, true);
  assert(audio.rattle.gain.value > rattle);
  audio.update(1200, .5, false, false);
  assert.equal(audio.master.gain.value, 0, 'Inactive simulation is silent');
  await $('audio-toggle').onclick();
  audio.update(1200, 1, false, true);
  assert.equal(audio.master.gain.value, 0, 'Muted audio stays silent');
  await $('audio-toggle').onclick();
  assert.equal(AudioContextMock.instances, 1, 'Repeated enabling reuses audio nodes');
  $('audio-volume').value = '0'; $('audio-volume').oninput();
  audio.update(1200, 1, false, true);
  assert.equal(audio.master.gain.value, 0);
  assert.equal($('audio-volume-value').textContent, '0%');
  $('audio-volume').value = '30'; $('audio-volume').oninput();
  audio.update(1200, 1, false, true);
  sandbox.document.hidden = true; listeners.visibilitychange();
  assert.equal(audio.master.gain.value, 0);
  listeners.pagehide();
  assert.equal(audio.enabled, false);
  assert.equal($('audio-toggle').attributes['aria-pressed'], 'false');
  audio.context.rejectResume = true;
  await $('audio-toggle').onclick();
  assert.equal(audio.enabled, false);
  assert.equal($('audio-toggle').disabled, false, 'User can retry a blocked audio start');
  assert.match($('audio-status').textContent, /Could not start/);
  console.log('PASS: audio activation, RPM/load response, shifts, engine braking, mute, volume, hidden tab, context reuse and retry');
})().catch(error => { console.error(error); process.exitCode = 1; });
