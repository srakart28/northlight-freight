// audio.js — every sound is synthesised with WebAudio after the first
// interaction: prop/jet engine that follows the throttle, wind rush that
// follows airspeed, a stall horn, ring chimes, crate thumps, and the soft
// click of hangar switches. No audio files, no network.

let ctx = null;
let engineOsc = null;
let engineGain = null;
let windGain = null;
let muted = false;

export function initAudio() {
  if (ctx) {
    if (ctx.state === 'suspended') ctx.resume();
    return;
  }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();

  engineOsc = ctx.createOscillator();
  engineOsc.type = 'sawtooth';
  engineOsc.frequency.value = 55;
  const engineFilter = ctx.createBiquadFilter();
  engineFilter.type = 'lowpass';
  engineFilter.frequency.value = 420;
  engineGain = ctx.createGain();
  engineGain.gain.value = 0;
  engineOsc.connect(engineFilter).connect(engineGain).connect(ctx.destination);
  engineOsc.start();

  const noiseBuffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const data = noiseBuffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  const wind = ctx.createBufferSource();
  wind.buffer = noiseBuffer;
  wind.loop = true;
  const windFilter = ctx.createBiquadFilter();
  windFilter.type = 'bandpass';
  windFilter.frequency.value = 700;
  windGain = ctx.createGain();
  windGain.gain.value = 0;
  wind.connect(windFilter).connect(windGain).connect(ctx.destination);
  wind.start();
}

export function setMuted(value) {
  muted = value;
  if (muted && ctx) {
    engineGain.gain.value = 0;
    windGain.gain.value = 0;
  }
  return muted;
}

export function isMuted() {
  return muted;
}

// Called every frame while flying; cheap parameter ramps only.
export function updateEngine(throttle, speedMs, engines, stalled) {
  if (!ctx || muted) return;
  const t = ctx.currentTime;
  const base = engines >= 2 ? 68 : 52;
  engineOsc.frequency.setTargetAtTime(base + throttle * 95 + speedMs * 0.35, t, 0.08);
  engineGain.gain.setTargetAtTime(0.015 + throttle * 0.075, t, 0.1);
  windGain.gain.setTargetAtTime(Math.min(0.11, speedMs * 0.0011) + (stalled ? 0.03 : 0), t, 0.15);
}

function tone(freq, dur, type = 'sine', gain = 0.12, when = 0, slideTo = null) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + when;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(ctx.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

export function playClick() { tone(880, 0.06, 'square', 0.05); }
export function playRing() { tone(1180, 0.22, 'sine', 0.14); tone(1770, 0.3, 'sine', 0.1, 0.07); }
export function playPhoto() { tone(2100, 0.05, 'square', 0.08); tone(1500, 0.08, 'square', 0.06, 0.06); }
export function playDrop() { tone(420, 0.35, 'sine', 0.1, 0, 140); }
export function playThump(hard = false) { tone(hard ? 70 : 105, hard ? 0.5 : 0.28, 'sine', hard ? 0.3 : 0.18, 0, 45); }
export function playStallHorn() { tone(740, 0.34, 'square', 0.07); tone(740, 0.34, 'square', 0.07, 0.42); }
export function playWarning() { tone(520, 0.16, 'triangle', 0.12); tone(520, 0.16, 'triangle', 0.12, 0.22); }
export function playFanfare(good) {
  const notes = good ? [523, 659, 784, 1046] : [392, 370, 349, 311];
  notes.forEach((n, i) => tone(n, 0.34, 'triangle', 0.13, i * 0.16));
}
export function playGearClunk() { tone(180, 0.14, 'square', 0.09, 0, 90); }
