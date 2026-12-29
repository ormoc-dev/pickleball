import { createControls } from "./controls.js?v=3";
import { createGame } from "./game.js?v=11";
import {
  ballCatalog,
  loadBall,
  loadMap,
  loadPaddle,
  paddleCatalog,
  saveBall,
  saveMap,
  savePaddle,
} from "./gear.js?v=2";
import { cancelFindMatch, findMatch, watchOnlineCount } from "./matchmaking.js";
import { createStudio } from "./studio.js";
import { setupPwaInstall } from "./pwa.js?v=2";
import { sfx } from "./audio.js?v=10";
import { createTouchLayout } from "./touch-layout.js?v=3";
import { physicalSize } from "./viewport.js";
import {
  loadCharacterName,
  nameInitials,
  loadLook,
  saveLook,
  saveCharacterName,
} from "./profile.js";

const canvas = document.getElementById("game-canvas");
const hud = document.getElementById("hud");
const lobby = document.getElementById("lobby");
const rules = document.getElementById("rules");
const searchOverlay = document.getElementById("search-overlay");
const winOverlay = document.getElementById("win-overlay");
const profileChip = document.getElementById("profile-chip");
const profileAvatar = document.getElementById("profile-avatar");
const profileName = document.getElementById("profile-name");
const findMatchBtn = document.getElementById("find-match-btn");
const modeBtn = document.getElementById("mode-btn");
const shopBtn = document.getElementById("shop-btn");
const modePanel = document.getElementById("mode-panel");
const shopOverlay = document.getElementById("shop-overlay");
const searchCancelBtn = document.getElementById("search-cancel-btn");
const searchRetryBtn = document.getElementById("search-retry-btn");
const searchHomeBtn = document.getElementById("search-home-btn");
const searchLede = document.getElementById("search-lede");
const searchTitle = document.getElementById("search-title");
const searchPulse = document.getElementById("search-pulse");
const againBtn = document.getElementById("again-btn");
const homeBtn = document.getElementById("home-btn");
const scoreEl = document.getElementById("score");
const youRoleEl = document.getElementById("you-role");
const youNameEl = document.getElementById("you-name");
const youPointsEl = document.getElementById("you-points");
const rivalRoleEl = document.getElementById("rival-role");
const rivalNameEl = document.getElementById("rival-name");
const rivalPointsEl = document.getElementById("rival-points");
const statusEl = document.getElementById("status");
const matchCountEl = document.getElementById("match-count");
const hintEl = document.getElementById("hint");
const skillEl = document.getElementById("skill");
const smashBtn = document.getElementById("smash-btn");
const smashCdEl = smashBtn?.querySelector(".smash-cd");
const touchControls = document.getElementById("touch-controls");
const winTitle = document.getElementById("win-title");
const winLede = document.getElementById("win-lede");
const soundButtons = [
  document.getElementById("sound-btn"),
  document.getElementById("sound-btn-hud"),
];
const settingsOverlay = document.getElementById("settings-overlay");
const editBar = document.getElementById("edit-bar");
const settingsButtons = [
  document.getElementById("settings-btn"),
  document.getElementById("settings-btn-hud"),
];

let characterName = loadCharacterName();
let appearance = loadLook();
let opponentName = "CPU";
let opponentRole = "CPU";
let searching = false;
let lastMatch = { kind: "online" };
const CPU_LABELS = { easy: "Easy", hard: "Hard", pro: "Pro" };
let youScore = 0;
let rivalScore = 0;

const controls = createControls({
  canvas,
  joystick: document.getElementById("joystick"),
  knob: document.getElementById("joystick-knob"),
  lookPad: document.getElementById("look-pad"),
  hitBtn: document.getElementById("hit-btn"),
  jumpBtn: document.getElementById("jump-btn"),
  smashBtn: document.getElementById("smash-btn"),
  dinkBtn: document.getElementById("dink-btn"),
  lobBtn: document.getElementById("lob-btn"),
});

const touchLayout = createTouchLayout({
  joystick: document.getElementById("joystick"),
  hitBtn: document.getElementById("hit-btn"),
  jumpBtn: document.getElementById("jump-btn"),
  smashBtn: document.getElementById("smash-btn"),
  dinkBtn: document.getElementById("dink-btn"),
  lobBtn: document.getElementById("lob-btn"),
  sizeInput: document.getElementById("button-size"),
  opacityInput: document.getElementById("button-opacity"),
});

function enableTouchControls() {
  document.body.classList.add("is-touch");
  if (document.body.classList.contains("is-playing")) touchControls.hidden = false;
  hintEl.textContent = "Stick move · Hit · Dink · Lob · Jump · Smash · drag to look";
}

if (controls.isTouch) {
  enableTouchControls();
} else {
  touchControls.hidden = true;
  hintEl.textContent = "WASD move · drag look · right click hit · Q dink · R lob · Space jump · E smash · V view";
  window.addEventListener(
    "touchstart",
    () => {
      enableTouchControls();
    },
    { once: true, passive: true }
  );
}

const rotateHint = document.getElementById("rotate-hint");

function isPhoneTouch() {
  return (
    document.body.classList.contains("is-touch") ||
    window.matchMedia("(pointer: coarse)").matches ||
    window.matchMedia("(max-width: 900px)").matches
  );
}

function isPortraitView() {
  const { width, height } = physicalSize();
  return height > width;
}

function isEditableTarget(target) {
  return Boolean(target?.closest?.("input, textarea, [contenteditable='true']"));
}

function lockNativeGestures() {
  const block = (event) => {
    if (isEditableTarget(event.target)) return;
    event.preventDefault();
  };
  document.addEventListener("contextmenu", block);
  document.addEventListener("selectstart", block);
  document.addEventListener("dragstart", block);
  document.addEventListener("gesturestart", (event) => {
    event.preventDefault();
  });
}

function isHandheldPlay() {
  return (
    document.body.classList.contains("is-touch") ||
    window.matchMedia("(pointer: coarse)").matches ||
    (navigator.maxTouchPoints > 0 && window.matchMedia("(max-width: 900px)").matches)
  );
}

function shouldForceLandscape() {
  if (!isHandheldPlay()) return false;
  if (
    !document.body.classList.contains("is-match-screen") &&
    !document.body.classList.contains("is-playing")
  ) {
    return false;
  }
  return isPortraitView();
}

function syncForcedLandscape() {
  const force = shouldForceLandscape();
  document.documentElement.classList.toggle("force-landscape", force);
  document.body.classList.toggle("force-landscape", force);
}

function overlayOpen() {
  return (
    !settingsOverlay.hidden ||
    !searchOverlay.hidden ||
    !winOverlay.hidden ||
    rules.open ||
    !editBar.hidden
  );
}

function syncRotateHint() {
  if (!rotateHint) return;
  const show =
    isPhoneTouch() &&
    isPortraitView() &&
    document.body.classList.contains("is-playing") &&
    !overlayOpen();
  rotateHint.hidden = !show;
}

function refreshViewport() {
  fillScreenMetrics();
  window.dispatchEvent(new Event("resize"));
  touchLayout.apply();
  syncRotateHint();
}

window.addEventListener("orientationchange", () => {
  refreshViewport();
  window.setTimeout(refreshViewport, 250);
  window.setTimeout(refreshViewport, 600);
});

window.addEventListener("resize", syncRotateHint);

if (window.visualViewport) {
  window.visualViewport.addEventListener("resize", refreshViewport);
}

function fullscreenElement() {
  return (
    document.fullscreenElement ||
    document.webkitFullscreenElement ||
    document.msFullscreenElement ||
    null
  );
}

function isStandaloneDisplay() {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    window.matchMedia("(display-mode: fullscreen)").matches ||
    window.navigator.standalone === true
  );
}

function fillScreenMetrics() {
  const { width, height } = physicalSize();
  const force = shouldForceLandscape();
  const appWidth = force ? height : width;
  const appHeight = force ? width : height;
  document.documentElement.style.setProperty("--view-width", `${width}px`);
  document.documentElement.style.setProperty("--view-height", `${height}px`);
  document.documentElement.style.setProperty("--app-width", `${appWidth}px`);
  document.documentElement.style.setProperty("--app-height", `${appHeight}px`);
  syncForcedLandscape();
}

async function enterGameFullscreen() {
  document.body.classList.add("is-match-screen");
  fillScreenMetrics();
  window.scrollTo(0, 0);
  if (fullscreenElement() || isStandaloneDisplay()) {
    refreshViewport();
    return true;
  }
  const root = document.documentElement;
  const request =
    root.requestFullscreen ||
    root.webkitRequestFullscreen ||
    root.webkitRequestFullScreen ||
    root.msRequestFullscreen;
  if (!request) {
    refreshViewport();
    return false;
  }
  try {
    let result;
    try {
      result = request.call(root, { navigationUI: "hide" });
    } catch {
      result = request.call(root);
    }
    if (result && typeof result.then === "function") await result;
    refreshViewport();
    return Boolean(fullscreenElement());
  } catch {
    try {
      const fallback = request.call(root);
      if (fallback && typeof fallback.then === "function") await fallback;
    } catch {
      /* Some phones keep the browser chrome and still fill the viewport. */
    }
    refreshViewport();
    return Boolean(fullscreenElement());
  }
}

async function exitGameFullscreen() {
  document.body.classList.remove("is-match-screen");
  if (!fullscreenElement()) {
    refreshViewport();
    return;
  }
  const exit =
    document.exitFullscreen ||
    document.webkitExitFullscreen ||
    document.msExitFullscreen;
  if (!exit) return;
  try {
    const result = exit.call(document);
    if (result && typeof result.then === "function") await result;
  } catch {
    /* Lobby still opens if the browser keeps fullscreen. */
  }
  refreshViewport();
}

async function preferLandscapePlay() {
  if (!isPhoneTouch()) return;
  try {
    if (screen.orientation && typeof screen.orientation.lock === "function") {
      await screen.orientation.lock("landscape");
    }
  } catch {
    /* iPhone Safari cannot lock orientation, so the layout rotates in CSS. */
  }
  refreshViewport();
}

function unlockPlayOrientation() {
  try {
    screen.orientation?.unlock?.();
  } catch {
    /* Some browsers keep the last orientation lock. */
  }
  document.documentElement.classList.remove("force-landscape");
  document.body.classList.remove("force-landscape");
}

function enterMatchScreen() {
  const pending = enterGameFullscreen();
  preferLandscapePlay();
  pending.finally(() => {
    preferLandscapePlay();
    refreshViewport();
  });
}

document.addEventListener("fullscreenchange", refreshViewport);
document.addEventListener("webkitfullscreenchange", refreshViewport);

function renderSoundButtons() {
  const muted = sfx.isMuted();
  for (const button of soundButtons) {
    if (!button) continue;
    button.classList.toggle("is-muted", muted);
    button.setAttribute("aria-pressed", muted ? "true" : "false");
    button.setAttribute("aria-label", muted ? "Sound off" : "Sound on");
    if (button.dataset.icon === "sound") {
      const onIcon = button.querySelector(".sound-on");
      const offIcon = button.querySelector(".sound-off");
      if (onIcon) onIcon.toggleAttribute("hidden", muted);
      if (offIcon) offIcon.toggleAttribute("hidden", !muted);
    } else {
      button.textContent = muted ? "Sound off" : "Sound on";
    }
  }
}

function unlockAudio() {
  sfx.unlock();
}

window.addEventListener("pointerdown", unlockAudio, { passive: true });
window.addEventListener("keydown", unlockAudio);

for (const button of soundButtons) {
  if (!button) continue;
  button.addEventListener("click", () => {
    sfx.unlock();
    sfx.toggleMute();
    renderSoundButtons();
    if (!sfx.isMuted()) sfx.ui();
  });
}

renderSoundButtons();

function renderSmashCooldown(cooldown = 0, maxCooldown = 2.2) {
  if (!smashBtn) return;
  const remaining = Math.max(0, cooldown);
  const cooling = remaining > 0.05;
  smashBtn.classList.toggle("is-cooling", cooling);
  smashBtn.style.setProperty("--smash-cd", cooling ? String(Math.min(1, remaining / maxCooldown)) : "0");
  if (smashCdEl) {
    smashCdEl.hidden = !cooling;
    smashCdEl.textContent = cooling ? remaining.toFixed(1) : "";
  }
  smashBtn.setAttribute(
    "aria-label",
    cooling ? `Smash cooling down ${remaining.toFixed(1)} seconds` : "Smash"
  );
}

function renderScore(you, rival) {
  youScore = you;
  rivalScore = rival;
  youNameEl.textContent = characterName || "Player";
  youPointsEl.textContent = String(you);
  rivalNameEl.textContent = opponentName;
  rivalPointsEl.textContent = String(rival);
  scoreEl.textContent = `You ${characterName} ${you} · ${opponentRole} ${opponentName} ${rival}`;
}

const game = createGame({
  canvas,
  controls,
  appearance,
  onRoles(serving) {
    const mine = serving === "you";
    youRoleEl.textContent = mine ? "You · Server" : "You · Receiver";
    rivalRoleEl.textContent = `${opponentRole} · ${mine ? "Receiver" : "Server"}`;
    youRoleEl.classList.toggle("serving", mine);
    rivalRoleEl.classList.toggle("serving", !mine);
  },
  onScore(you, rival) {
    renderScore(you, rival);
  },
  onStatus(text) {
    statusEl.textContent = text;
  },
  onCount(value) {
    if (!matchCountEl) return;
    if (!value) {
      matchCountEl.hidden = true;
      matchCountEl.classList.remove("is-pop");
      return;
    }
    matchCountEl.hidden = false;
    matchCountEl.textContent = String(value);
    matchCountEl.classList.remove("is-pop");
    void matchCountEl.offsetWidth;
    matchCountEl.classList.add("is-pop");
  },
  onSkill(info) {
    const text = typeof info === "string" ? info : info?.text || "Smash ready";
    const cooldown = typeof info === "object" ? Number(info.cooldown) || 0 : 0;
    const maxCooldown = typeof info === "object" ? Number(info.maxCooldown) || 2.2 : 2.2;
    skillEl.textContent = text;
    renderSmashCooldown(cooldown, maxCooldown);
  },
  onView(mode) {
    for (const button of document.querySelectorAll("#view-switch [data-view]")) {
      button.classList.toggle("is-active", button.dataset.view === mode);
    }
  },
  onOpponent(name) {
    opponentName = name || "CPU";
    opponentRole = opponentName === "CPU" ? "CPU" : "Rival";
    renderScore(youScore, rivalScore);
  },
  onWin(youWon, you, rival) {
    if (matchCountEl) matchCountEl.hidden = true;
    document.body.classList.remove("is-playing");
    hud.hidden = true;
    touchControls.hidden = true;
    winTitle.textContent = youWon ? "You win" : `${opponentName} wins`;
    winLede.textContent = `${you} – ${rival}`;
    winOverlay.hidden = false;
    syncRotateHint();
  },
});

function refreshProfile() {
  profileName.textContent = characterName;
  profileAvatar.textContent = nameInitials(characterName);
}

const studio = createStudio(game, (result) => {
  if (result) {
    characterName = saveCharacterName(result.name);
    appearance = saveLook(result.look);
  }
  showLobby();
});

let presenceActive = false;
function showOnline(count) {
  for (const el of document.querySelectorAll(".presence")) {
    el.textContent = count == null ? "Online count unavailable" : `${count} online · estimated`;
    el.classList.toggle("connected", count != null);
  }
}

function showLobby() {
  document.body.classList.add("is-lobby");
  document.body.classList.remove("is-playing");
  document.body.classList.remove("is-settings");
  studio.close();
  if (!presenceActive) {
    presenceActive = true;
    watchOnlineCount(showOnline);
  }
  searchOverlay.hidden = true;
  winOverlay.hidden = true;
  settingsOverlay.hidden = true;
  closeLobbySheets();
  editBar.hidden = true;
  hud.hidden = true;
  touchControls.hidden = true;
  lobby.hidden = false;
  refreshProfile();
  game.setNames(characterName, "CPU");
  game.enterLobby();
  renderSmashCooldown(0);
  unlockPlayOrientation();
  exitGameFullscreen();
  syncRotateHint();
}

function showMatchHud() {
  document.body.classList.remove("is-lobby");
  document.body.classList.add("is-playing");
  lobby.hidden = true;
  searchOverlay.hidden = true;
  winOverlay.hidden = true;
  closeLobbySheets();
  settingsOverlay.hidden = true;
  editBar.hidden = true;
  hud.hidden = false;
  if (controls.isTouch || document.body.classList.contains("is-touch")) {
    touchControls.hidden = false;
    touchLayout.apply();
  }
  canvas.tabIndex = 0;
  canvas.focus();
  enterMatchScreen();
  syncRotateHint();
  refreshViewport();
}

function beginCpuMatch(difficulty = "hard") {
  const level = CPU_LABELS[difficulty] ? difficulty : "hard";
  lastMatch = { kind: "cpu", difficulty: level };
  opponentName = "CPU";
  opponentRole = CPU_LABELS[level];
  game.setNames(characterName, opponentName);
  renderScore(0, 0);
  showMatchHud();
  game.start({
    mode: "cpu",
    difficulty: level,
    playerName: characterName,
    opponentName,
    map: loadMap(),
    paddle: loadPaddle(),
    ball: loadBall(),
  });
}

function closeLobbySheets() {
  if (modePanel) modePanel.hidden = true;
  modeBtn?.setAttribute("aria-expanded", "false");
}

function cssHex(color) {
  return `#${(color ?? 0).toString(16).padStart(6, "0")}`;
}

function shopCard(item, kind) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = `shop-card${item.locked ? " is-locked" : ""}`;
  button.dataset[kind] = item.id;
  button.disabled = !!item.locked;
  button.setAttribute("aria-pressed", "false");
  if (item.locked) button.setAttribute("aria-disabled", "true");
  const preview = document.createElement("span");
  preview.setAttribute("aria-hidden", "true");
  if (kind === "paddle") {
    preview.className = "shop-paddle";
    preview.style.setProperty("--paddle-face", item.face == null ? "#182334" : cssHex(item.face));
    preview.style.setProperty("--paddle-accent", item.accent == null ? "#182334" : cssHex(item.accent));
  } else {
    preview.className = "shop-ball";
    preview.style.setProperty("--ball-color", cssHex(item.color));
  }
  const name = document.createElement("strong");
  name.textContent = item.name;
  button.append(preview, name);
  if (item.locked) {
    const lock = document.createElement("span");
    lock.className = "shop-lock";
    lock.textContent = "Unavailable";
    button.append(lock);
  } else {
    const free = document.createElement("span");
    free.className = "shop-free";
    free.textContent = "Free";
    button.append(free);
  }
  return button;
}

function fillShopGrid(root, items, kind, locked) {
  if (!root) return;
  root.replaceChildren(...items.filter((item) => !!item.locked === locked).map((item) => shopCard(item, kind)));
}

function buildShopCatalog() {
  fillShopGrid(document.getElementById("shop-free-paddles"), paddleCatalog(), "paddle", false);
  fillShopGrid(document.getElementById("shop-special-paddles"), paddleCatalog(), "paddle", true);
  fillShopGrid(document.getElementById("shop-free-balls"), ballCatalog(), "ball", false);
  fillShopGrid(document.getElementById("shop-special-balls"), ballCatalog(), "ball", true);
}

function setShopTab(tab) {
  const next = tab === "balls" ? "balls" : "paddles";
  for (const button of document.querySelectorAll("[data-shop-tab]")) {
    const on = button.dataset.shopTab === next;
    button.classList.toggle("is-active", on);
    if (on) button.setAttribute("aria-current", "page");
    else button.removeAttribute("aria-current");
  }
  for (const panel of document.querySelectorAll("[data-shop-panel]")) {
    panel.hidden = panel.dataset.shopPanel !== next;
  }
  const title = document.getElementById("shop-section-title");
  if (title) title.textContent = next === "balls" ? "Balls" : "Paddles";
}

function openShop() {
  sfx.unlock();
  sfx.ui();
  closeLobbySheets();
  if (!settingsOverlay.hidden) closeSettings();
  setShopTab("paddles");
  renderShopPanel();
  shopOverlay.hidden = false;
  document.body.classList.add("is-shop");
  shopBtn?.setAttribute("aria-expanded", "true");
  syncRotateHint();
}

function closeShop() {
  if (!shopOverlay || shopOverlay.hidden) return;
  shopOverlay.hidden = true;
  document.body.classList.remove("is-shop");
  shopBtn?.setAttribute("aria-expanded", "false");
  sfx.ui();
  syncRotateHint();
}

function renderModePanel() {
  const map = typeof game.getMap === "function" ? game.getMap() : loadMap();
  for (const button of document.querySelectorAll("[data-map]")) {
    const on = button.dataset.map === map;
    button.classList.toggle("is-active", on);
    button.setAttribute("aria-pressed", on ? "true" : "false");
  }
}

function renderShopPanel() {
  const paddle = typeof game.getPaddle === "function" ? game.getPaddle() : loadPaddle();
  const ball = typeof game.getBall === "function" ? game.getBall() : loadBall();
  for (const button of document.querySelectorAll("[data-paddle]")) {
    const on = !button.disabled && button.dataset.paddle === paddle;
    button.classList.toggle("is-active", on);
    button.setAttribute("aria-pressed", on ? "true" : "false");
  }
  for (const button of document.querySelectorAll("[data-ball]")) {
    const on = !button.disabled && button.dataset.ball === ball;
    button.classList.toggle("is-active", on);
    button.setAttribute("aria-pressed", on ? "true" : "false");
  }
}

function toggleModePanel() {
  const open = modePanel.hidden;
  closeLobbySheets();
  if (!open) return;
  renderModePanel();
  modePanel.hidden = false;
  modeBtn.setAttribute("aria-expanded", "true");
}

function toggleShopPanel() {
  if (!shopOverlay || shopOverlay.hidden) openShop();
  else closeShop();
}

function setSearchIdle() {
  searchTitle.textContent = "Finding match…";
  searchLede.textContent = "Looking for an online opponent.";
  searchPulse.hidden = false;
  searchCancelBtn.hidden = false;
  searchRetryBtn.hidden = true;
  searchHomeBtn.hidden = true;
  searchOverlay.classList.remove("is-empty");
}

function setSearchEmpty() {
  searchTitle.textContent = "No opponent found";
  searchLede.textContent = "No online player is available right now.";
  searchPulse.hidden = true;
  searchCancelBtn.hidden = true;
  searchRetryBtn.hidden = false;
  searchHomeBtn.hidden = false;
  searchOverlay.classList.add("is-empty");
}

function beginOnlineMatch(result) {
  lastMatch = { kind: "online" };
  opponentName = result.opponentName || "Rival";
  opponentRole = "Rival";
  game.setNames(characterName, opponentName);
  renderScore(0, 0);
  showMatchHud();
  game.start({
    mode: "online",
    role: result.role,
    net: result.net,
    playerName: characterName,
    opponentName,
    map: loadMap(),
    paddle: loadPaddle(),
    ball: loadBall(),
  });
}

async function startFindMatch() {
  if (searching || !characterName) return;
  searching = true;
  lobby.hidden = true;
  winOverlay.hidden = true;
  closeLobbySheets();
  closeShop();
  searchOverlay.hidden = false;
  setSearchIdle();
  const result = await findMatch({
    name: characterName,
    onStatus(text) {
      searchLede.textContent = text;
    },
  });
  searching = false;
  if (searchOverlay.hidden) return;
  if (result) {
    searchOverlay.hidden = true;
    beginOnlineMatch(result);
    return;
  }
  setSearchEmpty();
}

profileChip.addEventListener("click", () => {
  lobby.hidden = true;
  studio.open(appearance, characterName);
});

document.getElementById("rules-btn").addEventListener("click", () => {
  document.getElementById("rules-controls").textContent = hintEl.textContent;
  rules.showModal();
});

findMatchBtn.addEventListener("click", () => {
  enterMatchScreen();
  sfx.unlock();
  sfx.ui();
  startFindMatch();
});

modeBtn.addEventListener("click", () => {
  sfx.unlock();
  sfx.ui();
  toggleModePanel();
});

shopBtn.addEventListener("click", () => {
  toggleShopPanel();
});

for (const button of document.querySelectorAll("[data-map]")) {
  button.addEventListener("click", () => {
    const map = saveMap(button.dataset.map);
    if (typeof game.setMap === "function") game.setMap(map);
    renderModePanel();
    sfx.ui();
  });
}

shopOverlay?.addEventListener("click", (event) => {
  const paddleBtn = event.target.closest("[data-paddle]");
  if (paddleBtn && !paddleBtn.disabled) {
    const paddle = savePaddle(paddleBtn.dataset.paddle);
    if (typeof game.setPaddle === "function") game.setPaddle(paddle);
    renderShopPanel();
    sfx.ui();
    return;
  }
  const ballBtn = event.target.closest("[data-ball]");
  if (ballBtn && !ballBtn.disabled) {
    const ball = saveBall(ballBtn.dataset.ball);
    if (typeof game.setBall === "function") game.setBall(ball);
    renderShopPanel();
    sfx.ui();
  }
});

for (const button of document.querySelectorAll("[data-shop-tab]")) {
  button.addEventListener("click", () => {
    sfx.ui();
    setShopTab(button.dataset.shopTab);
  });
}

document.getElementById("shop-close-btn")?.addEventListener("click", closeShop);
buildShopCatalog();

for (const button of document.querySelectorAll(".cpu-level-btn")) {
  button.addEventListener("click", () => {
    enterMatchScreen();
    sfx.unlock();
    sfx.ui();
    closeLobbySheets();
    closeShop();
    beginCpuMatch(button.dataset.level);
  });
}

searchCancelBtn.addEventListener("click", () => {
  cancelFindMatch();
  searching = false;
  searchOverlay.hidden = true;
  showLobby();
});

searchHomeBtn.addEventListener("click", () => {
  searchOverlay.hidden = true;
  showLobby();
});

searchRetryBtn.addEventListener("click", () => {
  enterMatchScreen();
  sfx.ui();
  startFindMatch();
});

againBtn.addEventListener("click", () => {
  enterMatchScreen();
  winOverlay.hidden = true;
  if (lastMatch.kind === "cpu") beginCpuMatch(lastMatch.difficulty);
  else startFindMatch();
});

homeBtn.addEventListener("click", () => {
  winOverlay.hidden = true;
  showLobby();
});

function retryMatchFullscreen() {
  if (!document.body.classList.contains("is-match-screen")) return;
  if (fullscreenElement() || isStandaloneDisplay()) return;
  enterGameFullscreen();
}

canvas.addEventListener("pointerdown", retryMatchFullscreen);
touchControls.addEventListener("pointerdown", retryMatchFullscreen);

canvas.addEventListener("click", () => {
  if (!document.body.classList.contains("is-playing")) return;
  if (!winOverlay.hidden) return;
  controls.requestLook();
});

const cameraDistanceInput = document.getElementById("camera-distance");
const cameraDistanceValue = document.getElementById("camera-distance-value");
const settingsRanges = [
  cameraDistanceInput,
  document.getElementById("button-size"),
  document.getElementById("button-opacity"),
].filter(Boolean);

function paintSettingsRange(input) {
  const min = Number(input.min);
  const max = Number(input.max);
  const span = Math.max(1, max - min);
  const fill = ((Number(input.value) - min) / span) * 100;
  input.style.setProperty("--fill", `${fill}%`);
}

function paintSettingsRanges() {
  for (const input of settingsRanges) paintSettingsRange(input);
}

for (const input of settingsRanges) {
  input.addEventListener("input", () => paintSettingsRange(input));
}

function cameraDistanceLabel(value) {
  if (value <= 20) return "Near";
  if (value >= 80) return "Far";
  if (value >= 45 && value <= 55) return "Default";
  return `${value}%`;
}

function renderCameraDistance() {
  if (!cameraDistanceInput || typeof game.getCameraDistance !== "function") return;
  const value = Math.round(game.getCameraDistance() * 100);
  cameraDistanceInput.value = String(value);
  if (cameraDistanceValue) cameraDistanceValue.textContent = cameraDistanceLabel(value);
  paintSettingsRange(cameraDistanceInput);
}

function setCameraPreview(on) {
  document.body.classList.toggle("is-camera-preview", Boolean(on));
}

if (cameraDistanceInput) {
  cameraDistanceInput.addEventListener("input", () => {
    const value = Number(cameraDistanceInput.value);
    if (typeof game.setCameraDistance === "function") game.setCameraDistance(value / 100);
    if (cameraDistanceValue) cameraDistanceValue.textContent = cameraDistanceLabel(value);
  });
  cameraDistanceInput.addEventListener("pointerdown", () => setCameraPreview(true));
  cameraDistanceInput.addEventListener("keydown", () => setCameraPreview(true));
  window.addEventListener("pointerup", () => setCameraPreview(false));
  window.addEventListener("pointercancel", () => setCameraPreview(false));
  cameraDistanceInput.addEventListener("keyup", () => setCameraPreview(false));
  cameraDistanceInput.addEventListener("blur", () => setCameraPreview(false));
}

for (const button of document.querySelectorAll("#view-switch [data-view]")) {
  button.addEventListener("click", () => {
    game.setView(button.dataset.view);
  });
}

const graphicsButtons = [...document.querySelectorAll("[data-graphics]")];
const frameRateButtons = [...document.querySelectorAll("[data-frame-rate]")];
const fpsReadout = document.getElementById("graphics-fps");
let fpsTimer = 0;

function renderFps() {
  if (!fpsReadout || typeof game.getFps !== "function") return;
  const fps = Math.round(game.getFps());
  fpsReadout.textContent = fps > 0 ? String(fps) : "—";
}

function renderGraphicsSettings() {
  const level = typeof game.getGraphics === "function" ? game.getGraphics() : "high";
  const rate = typeof game.getFrameRate === "function" ? game.getFrameRate() : 60;
  for (const button of graphicsButtons) {
    const on = button.dataset.graphics === level;
    button.classList.toggle("is-active", on);
    button.setAttribute("aria-pressed", on ? "true" : "false");
  }
  for (const button of frameRateButtons) {
    const on = Number(button.dataset.frameRate) === rate;
    button.classList.toggle("is-active", on);
    button.setAttribute("aria-pressed", on ? "true" : "false");
  }
  renderFps();
}

function startFpsMeter() {
  stopFpsMeter();
  renderFps();
  fpsTimer = window.setInterval(renderFps, 250);
}

function stopFpsMeter() {
  if (!fpsTimer) return;
  window.clearInterval(fpsTimer);
  fpsTimer = 0;
}

function setSettingsTab(tab) {
  const playing = document.body.classList.contains("is-playing");
  const next = tab === "match" && !playing ? "camera" : tab;
  for (const button of document.querySelectorAll("[data-settings-tab]")) {
    const on = button.dataset.settingsTab === next;
    button.classList.toggle("is-active", on);
    if (on) button.setAttribute("aria-current", "page");
    else button.removeAttribute("aria-current");
  }
  for (const panel of document.querySelectorAll("[data-settings-panel]")) {
    panel.hidden = panel.dataset.settingsPanel !== next;
  }
  const title = document.getElementById("settings-section-title");
  if (title) {
    title.textContent =
      next === "touch"
        ? "Touch controls"
        : next === "sound"
          ? "Sound"
          : next === "match"
            ? "Match"
            : next === "graphics"
              ? "Graphics"
              : "Camera";
  }
}

function openSettings() {
  sfx.unlock();
  sfx.ui();
  closeShop();
  const playing = document.body.classList.contains("is-playing");
  const matchTab = document.getElementById("settings-match-tab");
  if (matchTab) matchTab.hidden = !playing;
  setSettingsTab("camera");
  renderCameraDistance();
  renderGraphicsSettings();
  paintSettingsRanges();
  settingsOverlay.hidden = false;
  document.body.classList.add("is-settings");
  startFpsMeter();
  syncRotateHint();
}

function closeSettings() {
  settingsOverlay.hidden = true;
  document.body.classList.remove("is-settings");
  document.body.classList.remove("is-camera-preview");
  stopFpsMeter();
  syncRotateHint();
}

function startCustomize() {
  closeSettings();
  document.body.classList.add("is-touch");
  lobby.hidden = true;
  hud.hidden = true;
  touchControls.hidden = false;
  touchLayout.apply();
  touchLayout.startEditing();
  editBar.hidden = false;
  syncRotateHint();
}

function finishCustomize() {
  touchLayout.stopEditing();
  editBar.hidden = true;
  syncRotateHint();
  if (document.body.classList.contains("is-playing")) {
    hud.hidden = false;
    touchControls.hidden = false;
  } else {
    touchControls.hidden = true;
    lobby.hidden = false;
  }
}

for (const button of settingsButtons) {
  if (!button) continue;
  button.addEventListener("click", openSettings);
}

document.getElementById("settings-close-btn").addEventListener("click", closeSettings);
for (const button of document.querySelectorAll("[data-settings-tab]")) {
  button.addEventListener("click", () => {
    sfx.ui();
    setSettingsTab(button.dataset.settingsTab);
  });
}
for (const button of graphicsButtons) {
  button.addEventListener("click", () => {
    if (typeof game.setGraphics === "function") game.setGraphics(button.dataset.graphics);
    renderGraphicsSettings();
    sfx.ui();
  });
}
for (const button of frameRateButtons) {
  button.addEventListener("click", () => {
    if (typeof game.setFrameRate === "function") game.setFrameRate(button.dataset.frameRate);
    renderGraphicsSettings();
    sfx.ui();
  });
}
document.getElementById("customize-btn").addEventListener("click", startCustomize);
document.getElementById("reset-layout-btn").addEventListener("click", () => {
  touchLayout.reset();
  sfx.ui();
});
document.getElementById("edit-done-btn").addEventListener("click", finishCustomize);

game.setView("back");

lockNativeGestures();

if (characterName && appearance) showLobby();
else studio.open(null, characterName);
refreshViewport();

setupPwaInstall({
  installBtn: document.getElementById("install-btn"),
  alertEl: document.getElementById("install-alert"),
  hintTextEl: document.getElementById("install-hint-text"),
  installConfirmBtn: document.getElementById("install-confirm-btn"),
  installLaterBtn: document.getElementById("install-later-btn"),
});
