// Tiny synth SFX via Web Audio. No assets. See docs/SOUND_DESIGN.md.
const KEY = 'dailypage:sfx:v1';
let ctx = null;
let enabled = (() => {
  const v = localStorage.getItem(KEY);
  return v === null ? true : v === '1';
})();

function ensureCtx() {
  if (!enabled) return null;
  if (ctx) return ctx;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  return ctx;
}

function tone({ freq = 800, dur = 0.06, type = 'sine', gain = 0.12, glide = 0, delay = 0 }) {
  const a = ensureCtx();
  if (!a) return;
  if (a.state === 'suspended') a.resume();
  const t0 = a.currentTime + delay;
  const osc = a.createOscillator();
  const g = a.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (glide) osc.frequency.exponentialRampToValueAtTime(Math.max(20, freq + glide), t0 + dur);
  // soft attack + release to avoid clicks
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(gain, t0 + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(a.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

function noiseBurst({ dur = 0.18, gain = 0.05, cutoff = 1200 }) {
  const a = ensureCtx();
  if (!a) return;
  if (a.state === 'suspended') a.resume();
  const t0 = a.currentTime;
  const buf = a.createBuffer(1, Math.ceil(a.sampleRate * dur), a.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
  const src = a.createBufferSource();
  src.buffer = buf;
  const filt = a.createBiquadFilter();
  filt.type = 'lowpass';
  filt.frequency.value = cutoff;
  const g = a.createGain();
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(filt).connect(g).connect(a.destination);
  src.start(t0);
  src.stop(t0 + dur);
}

const RECIPES = {
  tap:     () => tone({ freq: 1400, dur: 0.045, type: 'triangle', gain: 0.07, glide: -120 }),
  tab:     () => tone({ freq: 980,  dur: 0.07,  type: 'sine',     gain: 0.10, glide: 220 }),
  toggle:  () => tone({ freq: 660,  dur: 0.08,  type: 'sine',     gain: 0.10, glide: 200 }),
  success: () => {
    tone({ freq: 660, dur: 0.09, type: 'sine', gain: 0.11 });
    tone({ freq: 880, dur: 0.13, type: 'sine', gain: 0.11, delay: 0.07 });
  },
  error:   () => {
    tone({ freq: 380, dur: 0.10, type: 'square', gain: 0.08 });
    tone({ freq: 280, dur: 0.13, type: 'square', gain: 0.08, delay: 0.09 });
  },
  page:    () => noiseBurst({ dur: 0.18, gain: 0.06, cutoff: 1400 }),
  // Plan-item action SFX. See docs/research/SFX.md.
  skip:    () => tone({ freq: 880, dur: 0.09, type: 'sine', gain: 0.08, glide: -360 }),
  postpone:() => {
    tone({ freq: 660, dur: 0.05, type: 'triangle', gain: 0.09 });
    tone({ freq: 780, dur: 0.05, type: 'sine',     gain: 0.09, delay: 0.04 });
  },
  regen:   () => {
    tone({ freq: 540, dur: 0.06, type: 'sine', gain: 0.08, glide: 280 });
    tone({ freq: 720, dur: 0.06, type: 'sine', gain: 0.08, glide: 320, delay: 0.05 });
  },
};

export function playSfx(name) {
  if (!enabled) return;
  const r = RECIPES[name];
  if (r) { try { r(); } catch {} }
}

export function setSfxEnabled(v) {
  enabled = !!v;
  localStorage.setItem(KEY, enabled ? '1' : '0');
  if (enabled) playSfx('toggle');
}

export function isSfxEnabled() { return enabled; }

// Unlock audio on first user gesture (browser autoplay policy).
const unlock = () => {
  if (ctx && ctx.state === 'suspended') ctx.resume();
  else ensureCtx();
};
window.addEventListener('pointerdown', unlock, { once: true, passive: true });
window.addEventListener('touchstart', unlock, { once: true, passive: true });
