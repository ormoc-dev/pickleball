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

function shade(color, amount) {
  const r = Math.max(0, Math.min(255, ((color >> 16) & 255) + amount));
  const g = Math.max(0, Math.min(255, ((color >> 8) & 255) + amount));
  const b = Math.max(0, Math.min(255, (color & 255) + amount));
  return (r << 16) | (g << 8) | b;
}

function paddleItem(id, name, face, accent, locked = false) {
  return { id, name, face, accent, locked };
}

function ballItem(id, name, color, locked = false) {
  return {
    id,
    name,
    color,
    emissive: shade(color, -48),
    marker: shade(color, 36),
    locked,
  };
}

const PADDLE_LIST = [
  paddleItem("graphite", "Graphite", null, null),
  paddleItem("lime", "Lime Edge", 0x2f5a16, 0xd5f552),
  paddleItem("ember", "Ember", 0x6b2418, 0xff8a3a),
  paddleItem("ocean", "Ocean", 0x123a5a, 0x4ec4e0),
  paddleItem("rose", "Rose", 0x6a2040, 0xff7aa2),
  paddleItem("gold", "Gold", 0x6a4a10, 0xf0c14a),
  paddleItem("violet", "Violet", 0x3a2060, 0xb48cff),
  paddleItem("ice", "Ice", 0x2a4a58, 0xb8f0ff),
  paddleItem("forest", "Forest", 0x1a3a22, 0x6dcc6a),
  paddleItem("coral", "Coral", 0x6a3028, 0xff8f78),
  paddleItem("carbon-pro", "Carbon Pro", 0x1a1f24, 0x9aa7b2, true),
  paddleItem("neon-rush", "Neon Rush", 0x102818, 0x39ff88, true),
  paddleItem("midnight", "Midnight", 0x12182a, 0x6d7cff, true),
  paddleItem("solar-flare", "Solar Flare", 0x5a2208, 0xffb347, true),
  paddleItem("arctic-fox", "Arctic Fox", 0xdfe8ee, 0x7ec8e3, true),
  paddleItem("crimson-king", "Crimson King", 0x4a0c14, 0xff3b4e, true),
  paddleItem("jade-dragon", "Jade Dragon", 0x0d3b32, 0x3dffc2, true),
  paddleItem("royal-purple", "Royal Purple", 0x2a1048, 0xd4a0ff, true),
  paddleItem("sandstorm", "Sandstorm", 0x6a4e28, 0xf0d29a, true),
  paddleItem("copper-line", "Copper Line", 0x4a2818, 0xd4844a, true),
  paddleItem("mint-chip", "Mint Chip", 0x1c3d34, 0x9ff0c8, true),
  paddleItem("berry-burst", "Berry Burst", 0x3a1038, 0xff5ad1, true),
  paddleItem("steel-wave", "Steel Wave", 0x2a333c, 0xb7c6d4, true),
  paddleItem("sunset-pro", "Sunset Pro", 0x5a1830, 0xff8a5a, true),
  paddleItem("aurora", "Aurora", 0x143048, 0x7dffd2, true),
  paddleItem("onyx-edge", "Onyx Edge", 0x0c0e12, 0xf2f4f6, true),
  paddleItem("citrus-pro", "Citrus Pro", 0x3a4a10, 0xe8ff4a, true),
  paddleItem("lava-core", "Lava Core", 0x3a0c08, 0xff5a1f, true),
  paddleItem("glacier", "Glacier", 0x1a3040, 0xd8f6ff, true),
  paddleItem("champion", "Champion", 0x3a2a08, 0xffe08a, true),
];

const BALL_LIST = [
  ballItem("classic", "Court Yellow", 0xeaff38),
  ballItem("white", "Match White", 0xf4f7ea),
  ballItem("ember", "Ember Orange", 0xff8a3a),
  ballItem("lime", "Lime Ball", 0xd5f552),
  ballItem("sky", "Sky Blue", 0x6ad4ff),
  ballItem("rose", "Rose Ball", 0xff7aa2),
  ballItem("gold", "Gold Ball", 0xf0c14a),
  ballItem("violet", "Violet Ball", 0xb48cff),
  ballItem("ice", "Ice Ball", 0xb8f0ff),
  ballItem("coral", "Coral Ball", 0xff8f78),
  ballItem("plasma", "Plasma", 0x39ff88, true),
  ballItem("galaxy", "Galaxy", 0x6d7cff, true),
  ballItem("solar", "Solar", 0xffb347, true),
  ballItem("crimson", "Crimson", 0xff3b4e, true),
  ballItem("jade", "Jade", 0x3dffc2, true),
  ballItem("royal", "Royal", 0xd4a0ff, true),
  ballItem("sand", "Sand", 0xf0d29a, true),
  ballItem("copper", "Copper", 0xd4844a, true),
  ballItem("mint", "Mint", 0x9ff0c8, true),
  ballItem("berry", "Berry", 0xff5ad1, true),
  ballItem("steel", "Steel", 0xb7c6d4, true),
  ballItem("sunset", "Sunset", 0xff8a5a, true),
  ballItem("aurora", "Aurora Ball", 0x7dffd2, true),
  ballItem("onyx", "Onyx", 0x2a2e34, true),
  ballItem("citrus", "Citrus", 0xe8ff4a, true),
  ballItem("lava", "Lava", 0xff5a1f, true),
  ballItem("glacier", "Glacier Ball", 0xd8f6ff, true),
  ballItem("champion", "Champion Ball", 0xffe08a, true),
  ballItem("neon", "Neon", 0x4dffef, true),
  ballItem("shadow", "Shadow", 0x6a7380, true),
];

function tableFrom(list) {
  return Object.fromEntries(list.map((item) => [item.id, item]));
}

export const PADDLES = tableFrom(PADDLE_LIST);
export const BALLS = tableFrom(BALL_LIST);

export function paddleCatalog() {
  return PADDLE_LIST;
}

export function ballCatalog() {
  return BALL_LIST;
}

function readChoice(key, table, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return table[raw] && !table[raw].locked ? raw : fallback;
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
  const next = PADDLES[id] && !PADDLES[id].locked ? id : loadPaddle();
  writeChoice(PADDLE_KEY, next);
  return next;
}

export function loadBall() {
  return readChoice(BALL_KEY, BALLS, "classic");
}

export function saveBall(id) {
  const next = BALLS[id] && !BALLS[id].locked ? id : loadBall();
  writeChoice(BALL_KEY, next);
  return next;
}

export function paddleLook(id) {
  const item = PADDLES[id];
  return item && !item.locked ? item : PADDLES.graphite;
}

export function ballLook(id) {
  const item = BALLS[id];
  return item && !item.locked ? item : BALLS.classic;
}
