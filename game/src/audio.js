// Tiny synthesized sound effects with WebAudio: no audio files, no network.
// Everything is a short oscillator blip shaped by an envelope, tuned per event.

let ctx = null;
let enabled = true;

function ensureContext() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freq, { type = 'sine', dur = 0.16, gain = 0.08, delay = 0, slide = 0 } = {}) {
  if (!enabled) return;
  const ac = ensureContext();
  if (!ac) return;
  const t0 = ac.currentTime + delay;
  const osc = ac.createOscillator();
  const amp = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), t0 + dur);
  amp.gain.setValueAtTime(0.0001, t0);
  amp.gain.exponentialRampToValueAtTime(gain, t0 + 0.015);
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(amp).connect(ac.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

export const sfx = {
  select() { tone(660, { dur: 0.07, gain: 0.04 }); },
  play() { tone(392, { type: 'triangle', dur: 0.14, gain: 0.09 }); tone(587, { type: 'triangle', dur: 0.18, gain: 0.07, delay: 0.05 }); },
  aiPlay() { tone(294, { type: 'triangle', dur: 0.16, gain: 0.08 }); tone(220, { type: 'triangle', dur: 0.2, gain: 0.06, delay: 0.06 }); },
  combo() { [523, 659, 784].forEach((f, i) => tone(f, { type: 'triangle', dur: 0.16, gain: 0.07, delay: i * 0.06 })); },
  damage() { tone(160, { type: 'sawtooth', dur: 0.22, gain: 0.06, slide: -70 }); },
  heal() { tone(523, { dur: 0.2, gain: 0.05, slide: 180 }); },
  turn() { tone(440, { type: 'triangle', dur: 0.12, gain: 0.06 }); },
  win() { [392, 523, 659, 784, 1047].forEach((f, i) => tone(f, { type: 'triangle', dur: 0.32, gain: 0.08, delay: i * 0.11 })); },
  loss() { [392, 330, 262, 196].forEach((f, i) => tone(f, { type: 'triangle', dur: 0.34, gain: 0.07, delay: i * 0.13 })); },
  denied() { tone(185, { type: 'square', dur: 0.09, gain: 0.03 }); },
};

export function toggleSound() {
  enabled = !enabled;
  if (enabled) sfx.select();
  return enabled;
}

export function soundEnabled() {
  return enabled;
}
