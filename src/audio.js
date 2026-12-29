const MUTE_KEY = "pickleCourt.muted";
const MUSIC_SRC = "public/bgmusic/xtremefreddy-game-music-loop-6-144641.mp3";
const MUSIC_VOLUME = 0.32;

let ctx = null;
let master = null;
let muted = readMuted();
let unlocked = false;
let musicBuffer = null;
let musicSource = null;
let musicGain = null;
let musicOffset = 0;
let musicStartedAt = 0;
let musicLoading = null;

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

function hideMediaChrome() {
  const session = navigator.mediaSession;
  if (!session) return;
  try {
    session.metadata = null;
    session.playbackState = "none";
  } catch {
    /* Some browsers lock media session fields. */
  }
}

function decodeAudio(audioCtx, data) {
  return new Promise((resolve, reject) => {
    const copy = data.slice(0);
    const maybePromise = audioCtx.decodeAudioData(copy, resolve, reject);
    if (maybePromise && typeof maybePromise.then === "function") {
      maybePromise.then(resolve, reject);
    }
  });
}

function loadMusic() {
  if (musicBuffer) return Promise.resolve(musicBuffer);
  if (musicLoading) return musicLoading;
  const audioCtx = ensure();
  if (!audioCtx) return Promise.resolve(null);
  musicLoading = fetch(new URL(MUSIC_SRC, document.baseURI))
    .then((response) => {
      if (!response.ok) throw new Error("music missing");
      return response.arrayBuffer();
    })
    .then((data) => decodeAudio(audioCtx, data))
    .then((buffer) => {
      musicBuffer = buffer;
      return buffer;
    })
    .catch(() => {
      musicLoading = null;
      return null;
    });
  return musicLoading;
}

function stopMusicSource() {
  if (!musicSource) return;
  try {
    musicSource.stop();
  } catch {
    /* Already stopped. */
  }
  try {
    musicSource.disconnect();
  } catch {
    /* Already disconnected. */
  }
  musicSource = null;
}

function pauseMusic() {
  if (musicSource && ctx && musicBuffer) {
    musicOffset = (musicOffset + (ctx.currentTime - musicStartedAt)) % musicBuffer.duration;
  }
  stopMusicSource();
}

function startMusic() {
  if (!unlocked || muted || document.hidden || musicSource || !musicBuffer || !ctx) return;
  if (!musicGain) {
    musicGain = ctx.createGain();
    musicGain.connect(ctx.destination);
  }
  musicGain.gain.value = MUSIC_VOLUME;
  musicSource = ctx.createBufferSource();
  musicSource.buffer = musicBuffer;
  musicSource.loop = true;
  musicSource.connect(musicGain);
  const offset = musicBuffer.duration ? musicOffset % musicBuffer.duration : 0;
  musicSource.start(0, offset);
  musicStartedAt = ctx.currentTime;
  hideMediaChrome();
}

function syncMusic() {
  hideMediaChrome();
  if (!unlocked) return;
  if (muted || document.hidden) {
    pauseMusic();
    if (musicGain) musicGain.gain.value = 0;
    return;
  }
  ensure();
  loadMusic().then((buffer) => {
    if (buffer) startMusic();
  });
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

document.addEventListener("visibilitychange", () => {
  syncMusic();
});

export const sfx = {
  unlock() {
    unlocked = true;
    ensure();
    hideMediaChrome();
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
  count(step = 1) {
    const freq = step >= 3 ? 740 : step === 2 ? 620 : 520;
    tone({ freq, duration: 0.12, type: "triangle", peak: 0.14 });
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
  dink() {
    noise({ duration: 0.05, peak: 0.1, hp: 1200, lp: 4200 });
    tone({ freq: 520, duration: 0.07, type: "sine", peak: 0.1, slide: -60 });
  },
  lob() {
    noise({ duration: 0.08, peak: 0.14, hp: 500, lp: 2400 });
    tone({ freq: 300, duration: 0.14, type: "triangle", peak: 0.12, slide: 180 });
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
