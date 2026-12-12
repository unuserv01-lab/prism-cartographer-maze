// audio-tones.js — tiny WebAudio chimes, no audio files.
// The context is created on the first user interaction (browser autoplay
// rules), everything is synthesised from oscillators, and M mutes it all.

let ctx = null;
let muted = false;

export function setMuted(value) {
  muted = value;
}

export function isMuted() {
  return muted;
}

// Call from any key press / click so the context may start.
export function unlockAudio() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') ctx.resume();
}

function tone(freq, startIn, duration, type = 'sine', volume = 0.16) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + startIn;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  gain.gain.setValueAtTime(0, t0);
  gain.gain.linearRampToValueAtTime(volume, t0 + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
  osc.connect(gain).connect(ctx.destination);
  osc.start(t0);
  osc.stop(t0 + duration + 0.05);
}

export const sounds = {
  step() { tone(220 + Math.random() * 40, 0, 0.05, 'triangle', 0.03); },
  bump() { tone(110, 0, 0.09, 'square', 0.06); },
  shard() { [880, 1174.66, 1567.98].forEach((f, i) => tone(f, i * 0.07, 0.28)); },
  key() { [659.25, 987.77].forEach((f, i) => tone(f, i * 0.09, 0.3, 'triangle', 0.18)); },
  gate() { [392, 523.25, 659.25, 783.99].forEach((f, i) => tone(f, i * 0.08, 0.35)); },
  compass() { tone(1318.5, 0, 0.4, 'sine', 0.14); tone(1975.5, 0.1, 0.35, 'sine', 0.1); },
  chalk() { tone(523.25, 0, 0.08, 'triangle', 0.1); },
  sentinel() { tone(185, 0, 0.3, 'sawtooth', 0.14); tone(138, 0.08, 0.32, 'sawtooth', 0.12); },
  locked() { tone(233, 0, 0.16, 'square', 0.07); tone(233, 0.18, 0.16, 'square', 0.07); },
  win() { [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => tone(f, i * 0.12, 0.5)); },
  levelComplete() { [523.25, 783.99, 1046.5].forEach((f, i) => tone(f, i * 0.1, 0.4)); },
  timeout() { [392, 329.63, 261.63].forEach((f, i) => tone(f, i * 0.16, 0.4, 'triangle', 0.14)); },
};
