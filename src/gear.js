const MAP_KEY = "pickleCourt.map";
const PADDLE_KEY = "pickleCourt.paddle";
const BALL_KEY = "pickleCourt.ball";

export const MAPS = {
  park: {
    id: "park",
    name: "Park Court",
    blurb: "Outdoor park with trees and street traffic",
  },
  club: {
    id: "club",
    name: "Club Court",
    blurb: "Indoor hall with a green playing surface",
  },
};

export const PADDLES = {
  graphite: {
    id: "graphite",
    name: "Graphite",
    face: null,
    accent: null,
  },
  lime: {
    id: "lime",
    name: "Lime Edge",
    face: 0x2f5a16,
    accent: 0xd5f552,
  },
  ember: {
    id: "ember",
    name: "Ember",
    face: 0x6b2418,
    accent: 0xff8a3a,
  },
};

export const BALLS = {
  classic: {
    id: "classic",
    name: "Court Yellow",
    color: 0xeaff38,
    emissive: 0xb5c920,
    marker: 0xf4ff6a,
  },
  white: {
    id: "white",
    name: "Match White",
    color: 0xf4f7ea,
    emissive: 0xcfd6b8,
    marker: 0xf7ffe8,
  },
  ember: {
    id: "ember",
    name: "Ember Orange",
    color: 0xff8a3a,
    emissive: 0xc45a18,
    marker: 0xffc48a,
  },
};

function readChoice(key, table, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return table[raw] ? raw : fallback;
  } catch {
    return fallback;
  }
}

function writeChoice(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* Private mode can block storage. */
  }
}

export function loadMap() {
  return readChoice(MAP_KEY, MAPS, "park");
}

export function saveMap(id) {
  const next = MAPS[id] ? id : "park";
  writeChoice(MAP_KEY, next);
  return next;
}

export function loadPaddle() {
  return readChoice(PADDLE_KEY, PADDLES, "graphite");
}

export function savePaddle(id) {
  const next = PADDLES[id] ? id : "graphite";
  writeChoice(PADDLE_KEY, next);
  return next;
}

export function loadBall() {
  return readChoice(BALL_KEY, BALLS, "classic");
}

export function saveBall(id) {
  const next = BALLS[id] ? id : "classic";
  writeChoice(BALL_KEY, next);
  return next;
}

export function paddleLook(id) {
  return PADDLES[id] || PADDLES.graphite;
}

export function ballLook(id) {
  return BALLS[id] || BALLS.classic;
}
