// Emberline Tactics — tiny synthesized sound kit. No audio files: every effect
// is a short WebAudio envelope, created lazily on the first user gesture so
// the page stays silent (and allowed) until the player clicks something.

let ctx = null;
let muted = false;

export function setMuted(value) { muted = value; }
export function isMuted() { return muted; }

function ensureContext() {
  if (ctx) {
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  return ctx;
}

// One oscillator blip with a pitch glide and a soft decay.
function tone(freq, endFreq, seconds, type, gain, delay = 0) {
  const ac = ensureContext();
  if (!ac || muted) return;
  const t0 = ac.currentTime + delay;
  const osc = ac.createOscillator();
  const amp = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  osc.frequency.exponentialRampToValueAtTime(Math.max(30, endFreq), t0 + seconds);
  amp.gain.setValueAtTime(gain, t0);
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + seconds);
  osc.connect(amp).connect(ac.destination);
  osc.start(t0);
  osc.stop(t0 + seconds + 0.02);
}

// Filtered noise burst for impacts, fire and whooshes.
function noise(seconds, filterFreq, gain, delay = 0) {
  const ac = ensureContext();
  if (!ac || muted) return;
  const t0 = ac.currentTime + delay;
  const buffer = ac.createBuffer(1, Math.ceil(ac.sampleRate * seconds), ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
  const source = ac.createBufferSource();
  source.buffer = buffer;
  const filter = ac.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(filterFreq, t0);
  filter.frequency.exponentialRampToValueAtTime(120, t0 + seconds);
  const amp = ac.createGain();
  amp.gain.setValueAtTime(gain, t0);
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + seconds);
  source.connect(filter).connect(amp).connect(ac.destination);
  source.start(t0);
}

export const sfx = {
  select() { tone(660, 880, 0.07, 'triangle', 0.05); },
  step() { noise(0.05, 700, 0.03); },
  sword() { noise(0.16, 3200, 0.10); tone(1180, 420, 0.14, 'sawtooth', 0.03); },
  bow() { tone(420, 140, 0.12, 'triangle', 0.07); noise(0.10, 2400, 0.05, 0.03); },
  fire() { noise(0.45, 900, 0.16); tone(160, 55, 0.4, 'sawtooth', 0.06); },
  heal() { tone(523, 784, 0.22, 'sine', 0.07); tone(784, 1046, 0.26, 'sine', 0.05, 0.09); },
  hurt() { tone(210, 90, 0.16, 'square', 0.06); },
  miss() { noise(0.14, 3600, 0.05); },
  stun() { tone(880, 880, 0.09, 'square', 0.05); tone(880, 880, 0.09, 'square', 0.05, 0.13); },
  death() { tone(330, 55, 0.5, 'triangle', 0.10); noise(0.3, 500, 0.08); },
  turn() { tone(392, 392, 0.09, 'triangle', 0.05); tone(587, 587, 0.12, 'triangle', 0.05, 0.08); },
  victory() { [523, 659, 784, 1046].forEach((f, i) => tone(f, f, 0.32, 'triangle', 0.08, i * 0.13)); },
  defeat() { [392, 330, 262, 196].forEach((f, i) => tone(f, f * 0.94, 0.36, 'triangle', 0.08, i * 0.16)); },
};
