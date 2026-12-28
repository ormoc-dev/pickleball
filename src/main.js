import { createControls } from "./controls.js";
import { createGame } from "./game.js";
import { cancelFindMatch, findMatch, watchOnlineCount } from "./matchmaking.js";
import { createStudio } from "./studio.js";
import { setupPwaInstall } from "./pwa.js";
import { sfx } from "./audio.js?v=7";
import { createTouchLayout } from "./touch-layout.js";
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
const cpuMatchBtn = document.getElementById("cpu-match-btn");
const cpuOverlay = document.getElementById("cpu-overlay");
const cpuCancelBtn = document.getElementById("cpu-cancel-btn");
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
});

const touchLayout = createTouchLayout({
  joystick: document.getElementById("joystick"),
  hitBtn: document.getElementById("hit-btn"),
  jumpBtn: document.getElementById("jump-btn"),
  smashBtn: document.getElementById("smash-btn"),
  sizeInput: document.getElementById("button-size"),
  opacityInput: document.getElementById("button-opacity"),
});

function enableTouchControls() {
  document.body.classList.add("is-touch");
  if (document.body.classList.contains("is-playing")) touchControls.hidden = false;
  hintEl.textContent = "Stick move · Hit · Jump · Smash · drag to look";
}

if (controls.isTouch) {
  enableTouchControls();
} else {
  touchControls.hidden = true;
  hintEl.textContent = "WASD move · drag look · right click hit · Space jump · E smash · V view";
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
  const vv = window.visualViewport;
  const width = (vv && vv.width) || window.innerWidth;
  const height = (vv && vv.height) || window.innerHeight;
  return height > width;
}

function overlayOpen() {
  return (
    !settingsOverlay.hidden ||
    !searchOverlay.hidden ||
    !cpuOverlay.hidden ||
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
  const vv = window.visualViewport;
  const width = Math.max(
    1,
    Math.round((vv && vv.width) || window.innerWidth || document.documentElement.clientWidth)
  );
  const height = Math.max(
    1,
    Math.round((vv && vv.height) || window.innerHeight || document.documentElement.clientHeight)
  );
  document.documentElement.style.setProperty("--app-width", `${width}px`);
  document.documentElement.style.setProperty("--app-height", `${height}px`);
}

async function enterGameFullscreen() {
  fillScreenMetrics();
  document.body.classList.add("is-match-screen");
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
    /* Browser play can still rotate by hand. */
  }
  syncRotateHint();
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
    button.textContent = muted ? "Sound off" : "Sound on";
    button.classList.toggle("is-muted", muted);
    button.setAttribute("aria-pressed", muted ? "true" : "false");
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
  studio.close();
  if (!presenceActive) {
    presenceActive = true;
    watchOnlineCount(showOnline);
  }
  searchOverlay.hidden = true;
  cpuOverlay.hidden = true;
  winOverlay.hidden = true;
  settingsOverlay.hidden = true;
  editBar.hidden = true;
  hud.hidden = true;
  touchControls.hidden = true;
  lobby.hidden = false;
  refreshProfile();
  game.setNames(characterName, "CPU");
  game.enterLobby();
  renderSmashCooldown(0);
  exitGameFullscreen();
  syncRotateHint();
}

function showMatchHud() {
  document.body.classList.remove("is-lobby");
  document.body.classList.add("is-playing");
  lobby.hidden = true;
  searchOverlay.hidden = true;
  cpuOverlay.hidden = true;
  winOverlay.hidden = true;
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
  });
}

function showCpuPicker() {
  cpuOverlay.hidden = false;
  syncRotateHint();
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
  });
}

async function startFindMatch() {
  if (searching || !characterName) return;
  searching = true;
  lobby.hidden = true;
  winOverlay.hidden = true;
  cpuOverlay.hidden = true;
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

cpuMatchBtn.addEventListener("click", () => {
  sfx.unlock();
  sfx.ui();
  showCpuPicker();
});

cpuCancelBtn.addEventListener("click", () => {
  cpuOverlay.hidden = true;
});

for (const button of document.querySelectorAll(".cpu-level-btn")) {
  button.addEventListener("click", () => {
    enterMatchScreen();
    sfx.unlock();
    sfx.ui();
    cpuOverlay.hidden = true;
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

for (const button of document.querySelectorAll("#view-switch [data-view]")) {
  button.addEventListener("click", () => {
    game.setView(button.dataset.view);
    closeSettings();
  });
}

function openSettings() {
  sfx.unlock();
  sfx.ui();
  const matchSettings = document.getElementById("settings-match");
  if (matchSettings) matchSettings.hidden = !document.body.classList.contains("is-playing");
  settingsOverlay.hidden = false;
  syncRotateHint();
}

function closeSettings() {
  settingsOverlay.hidden = true;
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
document.getElementById("customize-btn").addEventListener("click", startCustomize);
document.getElementById("reset-layout-btn").addEventListener("click", () => {
  touchLayout.reset();
  sfx.ui();
});
document.getElementById("edit-done-btn").addEventListener("click", finishCustomize);

game.setView("back");

if (characterName && appearance) showLobby();
else studio.open(null, characterName);
refreshViewport();

setupPwaInstall({
  installBtn: document.getElementById("install-btn"),
  hintEl: document.getElementById("install-hint"),
  hintTextEl: document.getElementById("install-hint-text"),
  hintCloseBtn: document.getElementById("install-hint-close"),
});
