const MUTE_KEY = "pickleCourt.muted";
const MUSIC_SRC = "public/bgmusic/xtremefreddy-game-music-loop-6-144641.mp3";
const MUSIC_VOLUME = 0.32;

let ctx = null;
let master = null;
let muted = readMuted();
let music = null;

function readMuted() {
  try {
    return localStorage.getItem(MUTE_KEY) === "1";
  } catch {
    return false;
  }
}

function writeMuted(value) {
  try {
    localStorage.setItem(MUTE_KEY, value ? "1" : "0");
  } catch {
    /* Private mode can block storage. */
  }
}

function ensureMusic() {
  if (music) return music;
  music = new Audio(MUSIC_SRC);
  music.loop = true;
  music.preload = "auto";
  music.volume = MUSIC_VOLUME;
  return music;
}

function syncMusic() {
  const track = ensureMusic();
  track.volume = MUSIC_VOLUME;
  if (muted) {
    track.pause();
    return;
  }
  const play = track.play();
  if (play && typeof play.catch === "function") play.catch(() => {});
}

function ensure() {
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return null;
  if (!ctx) {
    ctx = new AudioCtx();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.72;
    master.connect(ctx.destination);
  }
  if (ctx.state === "suspended") ctx.resume().catch(() => {});
  return ctx;
}

function now() {
  return ctx.currentTime;
}

function env(duration, peak) {
  const gain = ctx.createGain();
  const t = now();
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
  gain.connect(master);
  return gain;
}

function tone({ freq, duration, type = "sine", peak = 0.22, slide = 0, delay = 0 }) {
  if (!ensure() || muted) return;
  const osc = ctx.createOscillator();
  const t = now() + delay;
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slide) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), t + duration);
  }
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
  osc.connect(gain);
  gain.connect(master);
  osc.start(t);
  osc.stop(t + duration + 0.03);
}

function noise({ duration, peak = 0.18, hp = 700, lp = 4200, delay = 0 }) {
  if (!ensure() || muted) return;
  const t = now() + delay;
  const length = Math.max(1, Math.floor(ctx.sampleRate * duration));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const high = ctx.createBiquadFilter();
  high.type = "highpass";
  high.frequency.value = hp;
  const low = ctx.createBiquadFilter();
  low.type = "lowpass";
  low.frequency.value = lp;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
  src.connect(high);
  high.connect(low);
  low.connect(gain);
  gain.connect(master);
  src.start(t);
  src.stop(t + duration + 0.02);
}

export const sfx = {
  unlock() {
    ensure();
    syncMusic();
  },
  isMuted() {
    return muted;
  },
  setMuted(next) {
    muted = Boolean(next);
    writeMuted(muted);
    if (master) master.gain.value = muted ? 0 : 0.72;
    syncMusic();
    return muted;
  },
  toggleMute() {
    return this.setMuted(!muted);
  },
  ui() {
    tone({ freq: 620, duration: 0.06, type: "triangle", peak: 0.08 });
  },
  hit() {
    noise({ duration: 0.07, peak: 0.22, hp: 900, lp: 3800 });
    tone({ freq: 380, duration: 0.09, type: "triangle", peak: 0.16, slide: -140 });
  },
  smash() {
    noise({ duration: 0.12, peak: 0.32, hp: 400, lp: 2800 });
    tone({ freq: 180, duration: 0.16, type: "sawtooth", peak: 0.18, slide: -90 });
    tone({ freq: 720, duration: 0.08, type: "square", peak: 0.08, delay: 0.01 });
  },
  bounce() {
    tone({ freq: 260, duration: 0.08, type: "sine", peak: 0.16, slide: -80 });
    noise({ duration: 0.05, peak: 0.1, hp: 500, lp: 1800 });
  },
  net() {
    noise({ duration: 0.14, peak: 0.16, hp: 200, lp: 900 });
    tone({ freq: 140, duration: 0.12, type: "triangle", peak: 0.1 });
  },
  jump() {
    tone({ freq: 240, duration: 0.1, type: "sine", peak: 0.08, slide: 160 });
  },
  point(youScored) {
    if (youScored) {
      tone({ freq: 523, duration: 0.1, type: "triangle", peak: 0.14 });
      tone({ freq: 784, duration: 0.16, type: "triangle", peak: 0.14, delay: 0.09 });
    } else {
      tone({ freq: 392, duration: 0.12, type: "triangle", peak: 0.12 });
      tone({ freq: 294, duration: 0.16, type: "triangle", peak: 0.12, delay: 0.1 });
    }
  },
  cheer() {
    noise({ duration: 0.55, peak: 0.1, hp: 400, lp: 2200 });
    noise({ duration: 0.4, peak: 0.07, hp: 800, lp: 3000, delay: 0.08 });
  },
  start() {
    tone({ freq: 660, duration: 0.09, type: "square", peak: 0.08 });
    tone({ freq: 880, duration: 0.14, type: "square", peak: 0.08, delay: 0.1 });
  },
  win() {
    tone({ freq: 523, duration: 0.12, type: "triangle", peak: 0.14 });
    tone({ freq: 659, duration: 0.12, type: "triangle", peak: 0.14, delay: 0.12 });
    tone({ freq: 784, duration: 0.22, type: "triangle", peak: 0.16, delay: 0.24 });
  },
  lose() {
    tone({ freq: 392, duration: 0.16, type: "triangle", peak: 0.12 });
    tone({ freq: 311, duration: 0.22, type: "triangle", peak: 0.12, delay: 0.14 });
  },
};
