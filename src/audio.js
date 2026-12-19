// ---------------------------------------------------------------------------
// Drip Lab — Procedural Web Audio Alchemy Synthesizer + Capacitor Haptics
// ---------------------------------------------------------------------------

const MUTE_KEY = 'driplab_muted_v1';
const HAPTICS_KEY = 'driplab_haptics_v1';

let ctx = null;
let muted = false;
let adMuted = false;
let hapticsEnabled = true;

try {
  muted = localStorage.getItem(MUTE_KEY) === '1';
  const h = localStorage.getItem(HAPTICS_KEY);
  if (h !== null) hapticsEnabled = h === '1';
} catch {}

function ensureCtx() {
  if (muted || adMuted) return null;
  if (!ctx && typeof window !== 'undefined') {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (AC) {
      try { ctx = new AC(); } catch { return null; }
    }
  }
  if (ctx && ctx.state === 'suspended') {
    ctx.resume().catch(() => {});
  }
  return ctx;
}

function getHaptics() {
  try {
    const c = window?.Capacitor;
    if (c && c.isNativePlatform && c.isNativePlatform() && c.Plugins && c.Plugins.Haptics) {
      return c.Plugins.Haptics;
    }
  } catch {}
  return null;
}

function hapticImpact(style = 'LIGHT') {
  if (!hapticsEnabled) return;
  const H = getHaptics();
  if (H && H.impact) H.impact({ style }).catch(() => {});
}

function hapticSelect() {
  if (!hapticsEnabled) return;
  const H = getHaptics();
  if (H && H.selectionChanged) H.selectionChanged().catch(() => {});
}

function hapticNotify(type = 'SUCCESS') {
  if (!hapticsEnabled) return;
  const H = getHaptics();
  if (H && H.notification) H.notification({ type }).catch(() => {});
}

function tone(freq, dur, type = 'sine', gain = 0.12, delay = 0, freqEnd = null) {
  const ac = ensureCtx();
  if (!ac) return;
  const now = ac.currentTime + delay;
  const osc = ac.createOscillator();
  const g = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  if (freqEnd !== null) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + dur);
  }
  g.gain.setValueAtTime(0.0001, now);
  g.gain.linearRampToValueAtTime(gain, now + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
  osc.connect(g);
  g.connect(ac.destination);
  osc.start(now);
  osc.stop(now + dur + 0.02);
}

export const AudioFX = {
  isMuted() { return muted; },
  isHapticsEnabled() { return hapticsEnabled; },
  setMuted(v) {
    muted = Boolean(v);
    try { localStorage.setItem(MUTE_KEY, muted ? '1' : '0'); } catch {}
  },
  setHapticsEnabled(v) {
    hapticsEnabled = Boolean(v);
    try { localStorage.setItem(HAPTICS_KEY, hapticsEnabled ? '1' : '0'); } catch {}
  },
  setAdMuted(v) { adMuted = Boolean(v); },

  // Crisp borosilicate glass clink when lifting a vial
  playSelect() {
    hapticSelect();
    tone(1180, 0.08, 'sine', 0.09, 0, 1460);
    tone(2360, 0.06, 'triangle', 0.04, 0.005, 2520);
  },

  // Gentle glass set-down
  playDeselect() {
    hapticSelect();
    tone(740, 0.07, 'sine', 0.06, 0, 560);
  },

  // Liquid pour with pitch-ramping bubbles proportional to fill level
  playPour(fillBefore = 0, amount = 1) {
    hapticImpact('LIGHT');
    const baseFreq = 320 + fillBefore * 75;
    const steps = Math.max(3, amount * 3);
    for (let i = 0; i < steps; i++) {
      const t = i * 0.062;
      const f = baseFreq + i * 52 + (i % 2) * 35;
      tone(f, 0.09, 'sine', 0.075, t, f * 1.24);
    }
  },

  // Soft muted glass thud for invalid pour
  playError() {
    hapticNotify('ERROR');
    tone(190, 0.11, 'triangle', 0.1, 0, 120);
    tone(150, 0.1, 'sine', 0.08, 0.05, 110);
  },

  // Radiant Catalyst Ring Chain-Purify reaction + mystery cork pop!
  playCatalyst() {
    hapticImpact('HEAVY');
    // Cork pop transient
    tone(240, 0.08, 'sine', 0.14, 0, 680);
    // Ascending luminous alchemical crystal chord
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98];
    notes.forEach((n, idx) => {
      tone(n, 0.38, idx % 2 === 0 ? 'sine' : 'triangle', 0.09, 0.04 + idx * 0.055);
    });
  },

  // Vial completed (4 matching layers) — crystal cork seal + warm harmonic fifth
  playVialComplete() {
    hapticImpact('MEDIUM');
    tone(320, 0.06, 'sine', 0.1, 0, 620);
    tone(587.33, 0.28, 'sine', 0.1, 0.03);
    tone(880, 0.32, 'triangle', 0.08, 0.08);
    tone(1174.66, 0.36, 'sine', 0.07, 0.13);
  },

  // Level cleared celebration arpeggio
  playWin() {
    hapticNotify('SUCCESS');
    const chord = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    chord.forEach((f, i) => {
      tone(f, 0.48, 'sine', 0.1, i * 0.07);
      tone(f * 2, 0.26, 'triangle', 0.035, i * 0.07 + 0.02);
    });
  },

  // Coin earn / shop purchase sparkle
  playCoin() {
    hapticImpact('LIGHT');
    tone(987.77, 0.12, 'sine', 0.09, 0);
    tone(1318.51, 0.24, 'sine', 0.1, 0.06);
  },

  playClick() {
    hapticSelect();
    tone(660, 0.045, 'sine', 0.05, 0, 760);
  },
};
