import * as THREE from "three";
import { createAthlete } from "./athlete.js?v=2";
import { athleteOutfit, normalizeLook } from "./profile.js";
import { ballLook, loadBall, loadMap, loadPaddle, paddleLook } from "./gear.js?v=2";
import { addGrassTufts, addParkGround, createGrassTexture } from "./court-env.js";
import { createCrowd } from "./crowd.js";
import { createTrees } from "./trees.js";
import { createTraffic } from "./traffic.js";
import { mergeSimple } from "./mesh-merge.js";
import {
  PLAYER_SPEED, SWING_TIME, SMASH_TIME, moveAthlete, poseAthlete, resetMovement, trackPlay,
} from "./movement.js";
import { sfx } from "./audio.js?v=10";

const COURT_W = 6.1;
const COURT_L = 13.41;
const HALF_L = COURT_L / 2;
const CAMERA_KEY = "pickleCourt.cameraDistance";
const GRAPHICS_KEY = "pickleCourt.graphics";
const FRAME_RATE_KEY = "pickleCourt.frameRate";
const GRAPHICS_LEVELS = ["low", "medium", "high"];
const KITCHEN = 2.13;
const NET_H = 0.88;
const BALL_R = 0.095;
const GRAVITY = -13.5;
const CPU_LEVELS = {
  easy: {
    label: "Easy",
    speed: 3.15,
    missChance: 0.3,
    reaction: 0.34,
    aimJitter: 1.05,
    smashChance: 0.04,
    serveDelay: 0.95,
  },
  hard: {
    label: "Hard",
    speed: 4.55,
    missChance: 0.1,
    reaction: 0.19,
    aimJitter: 0.42,
    smashChance: 0.22,
    serveDelay: 0.7,
  },
  pro: {
    label: "Pro",
    speed: 5.45,
    missChance: 0.025,
    reaction: 0.1,
    aimJitter: 0.16,
    smashChance: 0.42,
    serveDelay: 0.48,
  },
};
const HIT_RANGE = 1.18;
const SMASH_RANGE = 1.32;
const WIN_SCORE = 11;
const JUMP_SPEED = 4;
const PLAYER_GRAVITY = -16;
const SMASH_COOLDOWN = 2.2;
const HIT_BUFFER = 0.28;
const SMASH_BUFFER = 0.36;

const LOW_POWER =
  window.matchMedia("(max-width: 900px)").matches ||
  window.matchMedia("(pointer: coarse)").matches ||
  (navigator.hardwareConcurrency || 8) <= 4;

function clampCameraDistance(value) {
  const next = Number(value);
  if (!Number.isFinite(next)) return 0.5;
  return Math.min(1, Math.max(0, next));
}

function loadCameraDistance() {
  try {
    const raw = localStorage.getItem(CAMERA_KEY);
    if (raw == null || raw === "") return 0.5;
    return clampCameraDistance(raw);
  } catch {
    return 0.5;
  }
}

function saveCameraDistance(value) {
  try {
    localStorage.setItem(CAMERA_KEY, String(value));
  } catch {
    /* Private mode can block storage. */
  }
}

function defaultGraphics() {
  return LOW_POWER ? "medium" : "high";
}

function clampGraphics(value) {
  return GRAPHICS_LEVELS.includes(value) ? value : defaultGraphics();
}

function loadGraphics() {
  try {
    const raw = localStorage.getItem(GRAPHICS_KEY);
    if (raw == null || raw === "") return defaultGraphics();
    return clampGraphics(raw);
  } catch {
    return defaultGraphics();
  }
}

function saveGraphics(value) {
  try {
    localStorage.setItem(GRAPHICS_KEY, value);
  } catch {
    /* Private mode can block storage. */
  }
}

function clampFrameRate(value) {
  const next = Number(value);
  if (next === 30 || next === 60 || next === 0) return next;
  return 60;
}

function loadFrameRate() {
  try {
    const raw = localStorage.getItem(FRAME_RATE_KEY);
    if (raw == null || raw === "") return 60;
    return clampFrameRate(raw);
  } catch {
    return 60;
  }
}

function saveFrameRate(value) {
  try {
    localStorage.setItem(FRAME_RATE_KEY, String(value));
  } catch {
    /* Private mode can block storage. */
  }
}

function pixelRatioFor(level) {
  const dpr = window.devicePixelRatio || 1;
  if (level === "low") return 1;
  if (level === "medium") return Math.min(dpr, 1.5);
  return Math.min(dpr, 2);
}

function shadowSizeFor(level) {
  if (level === "high") return 2048;
  if (level === "medium") return 1024;
  return 512;
}

export function createGame({ canvas, controls, appearance, onRoles, onScore, onStatus, onSkill, onView, onWin, onOpponent, onCount }) {
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  let graphicsLevel = loadGraphics();
  let frameRateCap = loadFrameRate();
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: "high-performance",
    alpha: false,
    stencil: false,
  });
  let pixelRatio = pixelRatioFor(graphicsLevel);
  renderer.setPixelRatio(pixelRatio);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = graphicsLevel === "low" ? THREE.NoToneMapping : THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.shadowMap.enabled = graphicsLevel !== "low";
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x8ec4de);
  const matchFog = new THREE.Fog(0xb7d4e4, 20, 62);
  const lobbyFog = new THREE.Fog(0xb2d6d4, 7, 41);

  const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 120);
  const player = {
    x: 0,
    y: 0,
    z: 5.4,
    vy: 0,
    yaw: 0,
    pitch: 0,
    facing: Math.PI,
    swing: 0,
    smash: 0,
    smashCooldown: 0,
    shotKind: "hit",
  };
  const cpu = {
    x: 0,
    y: 0,
    z: -5.4,
    vy: 0,
    yaw: 0,
    pitch: 0,
    facing: 0,
    swing: 0,
    smash: 0,
    smashCooldown: 0,
    shotKind: "hit",
  };
  resetMovement(player);
  resetMovement(cpu);

  let look = normalizeLook(appearance);
  let currentMap = loadMap();
  let currentPaddle = loadPaddle();
  let currentBall = loadBall();
  let preview = null;
  let lastServer = null;
  let receivedLook = false;
  const botLook = normalizeLook({ gender: "female", skin: 2, hair: 3, color: 1, face: 1, top: 1 });
  function outfitFor(baseLook) {
    const paddle = paddleLook(currentPaddle);
    return {
      ...athleteOutfit(baseLook),
      paddleFace: paddle.face,
      paddleAccent: paddle.accent,
    };
  }
  let you = createAthlete(outfitFor(look));
  let rival = createAthlete(athleteOutfit(botLook));
  scene.add(you.group, rival.group);
  const youPlate = createNameplate("Player");
  const rivalPlate = createNameplate("CPU");
  you.group.add(youPlate.sprite);
  rival.group.add(rivalPlate.sprite);

  function replaceAthlete(previous, next, plate, usePlayerGear = false) {
    const athlete = createAthlete(usePlayerGear ? outfitFor(next) : athleteOutfit(next));
    athlete.group.add(plate.sprite);
    scene.remove(previous.group);
    previous.dispose();
    scene.add(athlete.group);
    return athlete;
  }

  scene.add(new THREE.HemisphereLight(0xe3f4ff, 0x9dafa0, 1.18));
  scene.add(new THREE.AmbientLight(0xfff4df, 0.18));
  const sun = new THREE.DirectionalLight(0xffecd0, 2.08);
  sun.position.set(14, 22, 9);
  sun.castShadow = graphicsLevel !== "low";
  sun.shadow.mapSize.set(shadowSizeFor(graphicsLevel), shadowSizeFor(graphicsLevel));
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 60;
  sun.shadow.camera.left = -11;
  sun.shadow.camera.right = 11;
  sun.shadow.camera.top = 11;
  sun.shadow.camera.bottom = -11;
  sun.shadow.bias = -0.00025;
  sun.shadow.normalBias = 0.016;
  scene.add(sun);

  buildCourt(scene);
  const parkDecorStart = scene.children.length;
  const updateTrees = createTrees(scene, LOW_POWER);
  const updateTraffic = createTraffic(scene, LOW_POWER);
  const parkDecor = scene.children.slice(parkDecorStart);
  const crowd = createCrowd(scene, COURT_W, HALF_L, LOW_POWER);
  const indoorFloor = new THREE.Mesh(
    new THREE.PlaneGeometry(42, 42),
    new THREE.MeshLambertMaterial({ color: 0x8a6238 })
  );
  indoorFloor.rotation.x = -Math.PI / 2;
  indoorFloor.position.y = 0.004;
  indoorFloor.receiveShadow = true;
  indoorFloor.visible = false;
  scene.add(indoorFloor);
  applyMap();
  let parkTime = 0;

  const ballMesh = new THREE.Mesh(
    new THREE.SphereGeometry(BALL_R, 24, 16),
    new THREE.MeshStandardMaterial({
      map: pickleballTexture(),
      color: ballLook(currentBall).color,
      emissive: ballLook(currentBall).emissive,
      emissiveIntensity: 0.23,
      roughness: 0.52,
    })
  );
  ballMesh.castShadow = true;
  scene.add(ballMesh);

  const ballMarker = new THREE.Mesh(
    new THREE.RingGeometry(0.117, 0.143, 32),
    new THREE.MeshBasicMaterial({
      color: ballLook(currentBall).marker,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  ballMarker.rotation.x = -Math.PI / 2;
  scene.add(ballMarker);
  applyBall();

  const contactMap = shadowTexture();
  function contactShadow(size) {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(size, size),
      new THREE.MeshBasicMaterial({ map: contactMap, transparent: true, depthWrite: false }));
    mesh.rotation.x = -Math.PI / 2;
    scene.add(mesh);
    return mesh;
  }
  const nearShadow = contactShadow(1.18);
  const farShadow = contactShadow(1.18);
  const ballShadow = contactShadow(0.36);
  const bounceMark = new THREE.Mesh(new THREE.RingGeometry(0.88, 1, 32),
    new THREE.MeshBasicMaterial({ color: 0xf8ffba, transparent: true, depthWrite: false }));
  bounceMark.rotation.x = -Math.PI / 2;
  bounceMark.visible = false;
  scene.add(bounceMark);
  let bounceTime = 0;

  const ball = { x: 0, y: 1, z: 4.6, vx: 0, vy: 0, vz: 0 };
  const smashTrail = [];
  for (let i = 0; i < 7; i += 1) {
    const ghost = new THREE.Mesh(
      new THREE.SphereGeometry(BALL_R * (0.96 - i * 0.11), 10, 8),
      new THREE.MeshBasicMaterial({
        color: 0xfff1a8,
        transparent: true,
        depthWrite: false,
        opacity: 0,
      })
    );
    ghost.visible = false;
    scene.add(ghost);
    smashTrail.push(ghost);
  }
  const smashBurst = new THREE.Mesh(
    new THREE.RingGeometry(0.16, 0.18, 32),
    new THREE.MeshBasicMaterial({
      color: 0xffe08a,
      transparent: true,
      depthWrite: false,
      opacity: 0,
      side: THREE.DoubleSide,
    })
  );
  smashBurst.visible = false;
  scene.add(smashBurst);
  const hitBurst = new THREE.Mesh(
    new THREE.RingGeometry(0.12, 0.155, 28),
    new THREE.MeshBasicMaterial({
      color: 0xf4ff8a,
      transparent: true,
      depthWrite: false,
      opacity: 0,
      side: THREE.DoubleSide,
    })
  );
  hitBurst.visible = false;
  scene.add(hitBurst);
  const hitSparks = [];
  for (let i = 0; i < 8; i += 1) {
    const spark = new THREE.Mesh(
      new THREE.SphereGeometry(0.028, 6, 4),
      new THREE.MeshBasicMaterial({
        color: 0xfff4b0,
        transparent: true,
        depthWrite: false,
        opacity: 0,
      })
    );
    spark.visible = false;
    scene.add(spark);
    hitSparks.push({ mesh: spark, vx: 0, vy: 0, vz: 0 });
  }
  const clock = new THREE.Clock();
  let running = false;
  let matchOver = false;
  let raf = 0;
  let youScore = 0;
  let cpuScore = 0;
  let serving = "you";
  let phase = "serve";
  let countdown = 0;
  let countdownShown = 0;
  let lastHitter = null;
  let shotCount = 0;
  let bounceCount = 0;
  let rallyLive = false;
  let cpuSwingTimer = 0;
  let cpuMissed = false;
  let pointTimer = 0;
  let pointScored = false;
  let pointReason = "";
  let viewMode = "back";
  const viewOrder = ["back", "front", "side"];
  let cameraDistance = loadCameraDistance();
  let smashFx = 0;
  let hitFx = 0;
  let ballPunch = 0;
  let lastShotKind = "hit";
  let camShake = 0;
  const trailPoints = [];
  let sceneMode = "lobby";
  let matchKind = "cpu";
  let cpuLevel = CPU_LEVELS.hard;
  let netRole = null;
  let net = null;
  let opponentName = "CPU";
  let playerName = "You";
  let snapshot = null;
  let lastSnapAt = 0;
  const remoteInput = {
    x: 0,
    z: 0,
    swing: false,
    jump: false,
    smash: false,
    dink: false,
    lob: false,
    yaw: 0,
    pitch: 0,
  };
  let snapSendTimer = 0;
  let inputSendTimer = 0;
  let pendingGuestSwing = false;
  let pendingGuestJump = false;
  let pendingGuestSmash = false;
  let pendingGuestDink = false;
  let pendingGuestLob = false;
  let pendingGuestYaw = 0;
  let pendingGuestPitch = 0;
  let disconnectHandled = false;

  function viewSize() {
    const vv = window.visualViewport;
    const cssWidth = Number.parseFloat(
      getComputedStyle(document.documentElement).getPropertyValue("--app-width")
    );
    const cssHeight = Number.parseFloat(
      getComputedStyle(document.documentElement).getPropertyValue("--app-height")
    );
    return {
      width: Math.max(
        1,
        Math.round(cssWidth || (vv && vv.width) || window.innerWidth)
      ),
      height: Math.max(
        1,
        Math.round(cssHeight || (vv && vv.height) || window.innerHeight)
      ),
    };
  }

  function updateNameplateScale() {
    const { width, height } = viewSize();
    const compact = width < 700 || height < 520;
    const sx = compact ? 0.86 : 1.12;
    const sy = compact ? 0.22 : 0.28;
    youPlate.sprite.scale.set(sx, sy, 1);
    rivalPlate.sprite.scale.set(sx, sy, 1);
  }

  function resize() {
    const { width, height } = viewSize();
    camera.clearViewOffset();
    camera.aspect = width / height;
    camera.fov = height > width ? 70 : 55;
    if (preview && preview.width && preview.height) {
      // Shift the projection, not the athlete, to center the model beside the editor.
      const { x, y, width: w, height: h, portrait } = preview;
      const top = y === 0 && h < height ? 44 : 6;
      const bottom = 64;
      const available = Math.max(40, Math.min(h - top - bottom, w * 1.25));
      const distance = portrait ? 1.45 : 3.35;
      const span = portrait ? 0.76 : 2.25;
      camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(span * height / (2 * distance * available)));
      camera.setViewOffset(width, height, (width - w) / 2 - x, (height - h - top + bottom) / 2 - y, width, height);
    }
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(pixelRatio);
    renderer.setSize(width, height, false);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    updateNameplateScale();
  }

  let statusText = "";
  function setStatus(text) {
    statusText = text;
    onStatus(text);
  }

  function setCountdown(value) {
    if (onCount) onCount(value);
  }

  function beginCountdown() {
    phase = "count";
    rallyLive = false;
    countdown = 3;
    countdownShown = 1;
    setCountdown(1);
    setStatus("Get ready");
    sfx.count(1);
  }

  function updateCountdown(dt) {
    if (phase !== "count") return;
    countdown = Math.max(0, countdown - dt);
    const next = countdown > 2 ? 1 : countdown > 1 ? 2 : countdown > 0 ? 3 : 0;
    if (next && next !== countdownShown) {
      countdownShown = next;
      setCountdown(next);
      sfx.count(next);
    }
    if (countdown <= 0) {
      countdown = 0;
      countdownShown = 0;
      setCountdown(null);
      remoteInput.swing = remoteInput.smash = remoteInput.dink = remoteInput.lob = remoteInput.jump = false;
      resetBallForServe();
      if (netRole === "host") sendSnapshot();
    }
  }

  function otherSide(who) {
    return who === "you" ? "cpu" : "you";
  }

  // Court right is +x for the near player and -x for the far player.
  function serveCourt() {
    const score = serving === "you" ? youScore : cpuScore;
    return score % 2 === 0 ? 1 : -1;
  }

  function placeServeBall() {
    const server = serving === "you" ? player : cpu;
    const sign = serving === "you" ? 1 : -1;
    ball.x = server.x + sign * 0.34;
    ball.z = server.z - sign * 0.32;
    ball.y = 0.8 + Math.sin(clock.elapsedTime * 4) * 0.035;
  }

  function serveStatus() {
    const court = serveCourt() > 0 ? "right" : "left";
    if (serving !== "you") return `${opponentName} serves · ${court} court`;
    return `Your serve · ${court} · ${controls.isTouch ? "tap Hit" : "right click"}`;
  }

  function mustBounce() {
    return shotCount <= 2 && bounceCount === 0;
  }

  function rallyStatus() {
    if (lastHitter === "you") {
      return mustBounce() ? `${opponentName} must let it bounce` : `${opponentName} to hit`;
    }
    if (mustBounce()) return shotCount === 1 ? "Let the serve bounce" : "Let the return bounce";
    return bounceCount ? "Your hit · before the next bounce" : "Your hit · volley outside the kitchen";
  }

  function pointStatus() {
    const won = serving === "you";
    const result = pointScored
      ? won ? "Your point" : `${opponentName} scores`
      : won ? "Side out · your serve" : `Side out · ${opponentName} serves`;
    return `${result} · ${pointReason}`;
  }

  function resetBallForServe() {
    phase = "serve";
    rallyLive = false;
    lastHitter = null;
    shotCount = bounceCount = 0;
    pointReason = "";
    pointScored = false;
    cpuSwingTimer = cpuLevel.serveDelay;
    cpuMissed = false;
    for (const actor of [player, cpu]) {
      const sign = actor === player ? 1 : -1;
      const server = (actor === player) === (serving === "you");
      actor.x = sign * serveCourt() * 1.45;
      actor.z = sign * (HALF_L + (server ? 0.55 : 0.15));
      actor.facing = sign > 0 ? Math.PI : 0;
      actor.y = actor.vy = actor.swing = actor.smash = actor.volleyTime = 0;
      actor.swingBuffer = actor.smashBuffer = actor.dinkBuffer = actor.lobBuffer = 0;
      actor.shotKind = "hit";
      resetMovement(actor);
      actor.inKitchen = false;
    }
    ball.vx = ball.vy = ball.vz = 0;
    placeServeBall();
    setStatus(serveStatus());
  }

  function shotKindOf(kind) {
    return kind === "smash" || kind === "dink" || kind === "lob" ? kind : "hit";
  }

  function shotAim(from, dir, kind = "hit") {
    const shot = shotKindOf(kind);
    const smash = shot === "smash";
    const dink = shot === "dink";
    const lob = shot === "lob";
    const isServe = phase === "serve";
    const actor = from === "you" ? player : cpu;
    const bot = from === "cpu" && matchKind === "cpu";
    const jitter = bot ? (Math.random() - 0.5) * cpuLevel.aimJitter : 0;
    const yaw = -dir * actor.yaw;
    let targetX;
    if (isServe) {
      targetX = dir * serveCourt() * 1.45 + yaw + jitter;
    } else if (bot) {
      targetX = (player.x >= 0 ? -1.85 : 1.85) + jitter;
    } else {
      const contact = ball.x - actor.x;
      let side = -Math.sign(ball.x) || dir;
      if (Math.abs(actor.moveX) > 0.2) side = Math.sign(actor.moveX);
      else if (Math.abs(yaw) > 0.12) side = Math.sign(yaw);
      else if (Math.abs(contact) > 0.18) side = Math.sign(contact);
      targetX = side * (1.8 + Math.abs(actor.moveX) * 0.5) + yaw * 0.8;
    }

    // Solve the arc to the intended first bounce. Lift low contacts enough
    // to clear the tape without driving high volleys beyond the baseline.
    const depth = isServe ? 4.95 : smash ? 4.4 : dink ? 2.28 : lob ? 5.55 : 4.9 + jitter;
    const distance = Math.abs(ball.z) + depth;
    const speed = smash ? 13.2 : dink ? 5.5 : lob ? 6.8 : isServe ? 9.1 : bot ? 8.7 : 9.4;
    const fraction = Math.abs(ball.z) / distance;
    const lineY = ball.y + (BALL_R - ball.y) * fraction;
    const lift = Math.max(0, NET_H + BALL_R + (lob ? 0.55 : 0.12) - lineY);
    const clearTime = Math.sqrt((2 * lift) / (-GRAVITY * fraction * (1 - fraction)));
    const flight = Math.max(
      distance / speed,
      Math.min(clearTime, lob ? 1.95 : 1.45),
      lob ? 1.28 : 0
    );
    ball.vx = (targetX - ball.x) / flight;
    ball.vz = dir * distance / flight;
    ball.vy = (BALL_R - ball.y) / flight - GRAVITY * flight / 2;
  }

  function startRally(from, dir, kind = "hit") {
    const shot = shotKindOf(kind);
    shotAim(from, dir, shot);
    lastHitter = from;
    lastShotKind = shot;
    rallyLive = true;
    shotCount += 1;
    bounceCount = 0;
    cpuSwingTimer = cpuLevel.reaction;
    cpuMissed = false;
    phase = "rally";
    playShotFx(shot);
    setStatus(rallyStatus());
  }

  function burstSparks(kind) {
    const palette = {
      smash: 0xffc44d,
      dink: 0xb8ffd8,
      lob: 0xb7e4ff,
      hit: 0xf4ff8a,
    };
    const color = palette[kind] || palette.hit;
    const speed = kind === "smash" ? 3.4 : kind === "lob" ? 2.1 : kind === "dink" ? 1.3 : 2.2;
    hitSparks.forEach((spark, i) => {
      const angle = (i / hitSparks.length) * Math.PI * 2;
      spark.vx = Math.cos(angle) * speed;
      spark.vy = (kind === "lob" ? 2.4 : 1.2) + (i % 3) * 0.35;
      spark.vz = Math.sin(angle) * speed * 0.7;
      spark.mesh.material.color.setHex(color);
      spark.mesh.position.set(ball.x, ball.y, ball.z);
      spark.mesh.visible = true;
      spark.mesh.material.opacity = 0.9;
    });
  }

  function playShotFx(kind = "hit") {
    const shot = shotKindOf(kind === true ? "smash" : kind === false ? "hit" : kind);
    clearSmashFx();
    if (reducedMotion.matches) return;
    lastShotKind = shot;
    hitFx = shot === "smash" ? 0.42 : shot === "dink" ? 0.28 : 0.34;
    ballPunch = shot === "smash" ? 0.28 : shot === "dink" ? 0.1 : shot === "lob" ? 0.16 : 0.18;
    hitBurst.visible = true;
    hitBurst.position.set(ball.x, ball.y, ball.z);
    hitBurst.lookAt(camera.position);
    hitBurst.scale.setScalar(shot === "smash" ? 0.85 : 0.62);
    hitBurst.material.opacity = shot === "dink" ? 0.55 : 0.82;
    hitBurst.material.color.setHex(
      shot === "smash" ? 0xffc44d : shot === "dink" ? 0xb8ffd8 : shot === "lob" ? 0x9fd8ff : 0xf4ff8a
    );
    burstSparks(shot);
    ballMarker.material.color.setHex(
      shot === "smash" ? 0xffc44d : shot === "dink" ? 0xb8ffd8 : shot === "lob" ? 0x9fd8ff : 0xf4ff6a
    );
    if (shot !== "smash") {
      smashFx = shot === "hit" ? 0.22 : 0.16;
      return;
    }
    smashFx = 0.55;
    camShake = 0.11;
    smashBurst.visible = true;
    smashBurst.position.set(ball.x, ball.y, ball.z);
    smashBurst.lookAt(camera.position);
    smashBurst.scale.setScalar(0.78);
    smashBurst.material.opacity = 0.88;
  }

  function markBounce() {
    if (reducedMotion.matches) return;
    bounceTime = 0.28;
    bounceMark.position.set(ball.x, 0.036, ball.z);
  }

  function clearSmashFx() {
    smashFx = 0;
    hitFx = 0;
    ballPunch = 0;
    ballMesh.material.emissiveIntensity = 0.23;
    ballMesh.scale.set(1, 1, 1);
    ballMarker.material.color.setHex(0xf4ff6a);
    smashBurst.visible = false;
    smashBurst.material.opacity = 0;
    hitBurst.visible = false;
    hitBurst.material.opacity = 0;
    for (const ghost of smashTrail) {
      ghost.visible = false;
      ghost.material.opacity = 0;
    }
    for (const spark of hitSparks) {
      spark.mesh.visible = false;
      spark.mesh.material.opacity = 0;
    }
    trailPoints.length = 0;
  }

  function updateSmashFx(dt) {
    ballPunch = Math.max(0, ballPunch - dt * 1.8);
    const squash = 1 + ballPunch;
    ballMesh.scale.set(squash, 1 / Math.sqrt(squash), squash);
    if (hitFx > 0) {
      hitFx = Math.max(0, hitFx - dt);
      if (hitBurst.visible) {
        hitBurst.scale.addScalar(dt * (lastShotKind === "smash" ? 7.4 : 5.2));
        hitBurst.material.opacity = Math.max(0, hitBurst.material.opacity - dt * 3.6);
        hitBurst.lookAt(camera.position);
        if (hitBurst.material.opacity <= 0.02) hitBurst.visible = false;
      }
      for (const spark of hitSparks) {
        if (!spark.mesh.visible) continue;
        spark.vy -= 6.5 * dt;
        spark.mesh.position.x += spark.vx * dt;
        spark.mesh.position.y += spark.vy * dt;
        spark.mesh.position.z += spark.vz * dt;
        spark.mesh.material.opacity = Math.max(0, spark.mesh.material.opacity - dt * 2.8);
        if (spark.mesh.material.opacity <= 0.02) spark.mesh.visible = false;
      }
    }
    if (smashFx <= 0 && hitFx <= 0 && ballPunch <= 0) {
      if (hitBurst.visible || smashBurst.visible) clearSmashFx();
      else {
        ballMesh.material.emissiveIntensity = 0.23;
        ballMesh.scale.set(1, 1, 1);
        ballMarker.material.color.setHex(0xf4ff6a);
      }
      return;
    }
    if (smashFx > 0) {
      smashFx = Math.max(0, smashFx - dt);
      trailPoints.unshift({ x: ball.x, y: ball.y, z: ball.z });
      if (trailPoints.length > smashTrail.length) trailPoints.pop();
      smashTrail.forEach((ghost, i) => {
        const point = trailPoints[i];
        if (!point || smashFx <= 0) {
          ghost.visible = false;
          return;
        }
        ghost.visible = true;
        ghost.position.set(point.x, point.y, point.z);
        ghost.material.color.setHex(
          lastShotKind === "dink" ? 0xc9ffe4 : lastShotKind === "lob" ? 0xc5ebff : lastShotKind === "smash" ? 0xfff1a8 : 0xf7ffb0
        );
        ghost.material.opacity = (1 - i / smashTrail.length) * smashFx * (lastShotKind === "smash" ? 1 : 0.7);
      });
      if (smashBurst.visible) {
        smashBurst.scale.addScalar(dt * 6.8);
        smashBurst.material.opacity = Math.max(0, smashBurst.material.opacity - dt * 4);
        smashBurst.lookAt(camera.position);
        if (smashBurst.material.opacity <= 0.02) smashBurst.visible = false;
      }
    }
    ballMesh.material.emissiveIntensity = 0.23 + Math.max(smashFx, hitFx) * (lastShotKind === "smash" ? 1.15 : 0.7);
  }

  function awardPoint(winner, reason) {
    if (phase === "point" || matchOver) return;
    phase = "point";
    rallyLive = false;
    clearSmashFx();
    pointTimer = 1.55;
    pointScored = winner === serving;
    pointReason = reason;
    if (pointScored) {
      if (winner === "you") youScore += 1;
      else cpuScore += 1;
    }
    serving = winner;
    onScore(youScore, cpuScore);
    setStatus(pointStatus());
    crowd.cheer();

    const youWon = youScore >= WIN_SCORE && youScore - cpuScore >= 2;
    const cpuWon = cpuScore >= WIN_SCORE && cpuScore - youScore >= 2;
    sfx.point(winner === "you");
    sfx.cheer();
    if (youWon || cpuWon) {
      matchOver = true;
      running = false;
      controls.releaseLook();
      if (youWon) sfx.win();
      else sfx.lose();
      onWin(youWon, youScore, cpuScore);
    }
  }

  function inCourt(x, z) {
    return Math.abs(x) <= COURT_W / 2 && Math.abs(z) <= HALF_L;
  }

  function sideOf(z) {
    return z >= 0 ? "you" : "cpu";
  }

  function canReach(who, smash = false) {
    const actor = who === "you" ? player : cpu;
    if (phase === "serve") return serving === who && !smash && actor.y === 0;
    if (!rallyLive || who === lastHitter || sideOf(ball.z) !== who || Math.abs(ball.z) < 0.05) return false;
    if (smash && (actor.smashCooldown > 0 || ball.y < 0.75 + actor.y)) return false;
    const dist = Math.hypot(ball.x - actor.x, ball.z - actor.z);
    const range = smash ? SMASH_RANGE : HIT_RANGE;
    const reach = (smash ? 2.25 : 2.05) + actor.y;
    return dist <= range && ball.y <= reach && ball.y >= 0.18 + actor.y;
  }

  function volleyFault(actor) {
    if (!rallyLive || bounceCount) return null;
    if (mustBounce()) return shotCount === 1 ? "serve must bounce" : "return must bounce";
    if (actor.inKitchen || Math.abs(actor.z) <= KITCHEN) return "kitchen volley";
    return null;
  }

  function playShotSound(kind) {
    if (kind === "smash" && typeof sfx.smash === "function") sfx.smash();
    else if (kind === "dink" && typeof sfx.dink === "function") sfx.dink();
    else if (kind === "lob" && typeof sfx.lob === "function") sfx.lob();
    else if (typeof sfx.hit === "function") sfx.hit();
  }

  function tryHit(who, kind = "hit") {
    const shot = kind === true ? "smash" : shotKindOf(kind);
    const smash = shot === "smash";
    if (!canReach(who, smash)) return false;
    const actor = who === "you" ? player : cpu;
    const fault = volleyFault(actor);
    if (fault) {
      awardPoint(otherSide(who), fault);
      return true;
    }
    if (phase === "serve") placeServeBall();
    // A volley includes the follow-through and the landing of a jump.
    if (rallyLive && !bounceCount) actor.volleyTime = 0.2;
    actor.swing = smash ? SMASH_TIME : SWING_TIME;
    actor.smash = smash ? SMASH_TIME : 0;
    actor.shotKind = phase === "serve" ? "hit" : shot;
    actor.hitSide = (ball.x - actor.x) * Math.cos(actor.facing)
      - (ball.z - actor.z) * Math.sin(actor.facing) < -0.1 ? -1 : 1;
    actor.hitHeight = ball.y - actor.y;
    if (smash && actor.y < 0.05) actor.vy = JUMP_SPEED * 0.78;
    startRally(who, who === "you" ? -1 : 1, actor.shotKind);
    if (smash) actor.smashCooldown = SMASH_COOLDOWN;
    playShotSound(actor.shotKind);
    return true;
  }

  function incomingOnYourSide() {
    return rallyLive && lastHitter === "cpu" && ball.z > 0.12 && !volleyFault(player);
  }

  function smashAvailable() {
    return player.smashCooldown <= 0 && incomingOnYourSide() && canReach("you", true);
  }

  function applyJumpPhysics(actor, dt) {
    if (actor.y === 0) actor.inKitchen = Math.abs(actor.z) <= KITCHEN;
    actor.vy = (actor.vy || 0) + PLAYER_GRAVITY * dt;
    actor.y = (actor.y || 0) + actor.vy * dt;
    if (actor.y <= 0) {
      actor.y = 0;
      actor.vy = 0;
      actor.inKitchen = Math.abs(actor.z) <= KITCHEN;
      if (rallyLive && actor.volleyTime > 0 && actor.inKitchen) {
        awardPoint(actor === player ? "cpu" : "you", "volley into kitchen");
      }
      actor.volleyTime = Math.max(0, actor.volleyTime - dt);
    }
  }

  function updateSkillHud() {
    if (!onSkill) return;
    const cooldown = Math.max(0, player.smashCooldown);
    let text = "Smash ready";
    if (cooldown > 0) {
      text = `Smash ${cooldown.toFixed(1)}s`;
    } else if (smashAvailable()) {
      text = controls.isTouch ? "Smash now" : "Smash now · E";
    } else if (incomingOnYourSide() && cooldown <= 0) {
      text = controls.isTouch ? "Ball coming · Smash" : "Ball coming · E smash";
    }
    onSkill({ text, cooldown, maxCooldown: SMASH_COOLDOWN });
  }

  function timeToGround() {
    const height = Math.max(0, ball.y - BALL_R);
    return (ball.vy + Math.sqrt(ball.vy ** 2 - 2 * GRAVITY * height)) / -GRAVITY;
  }

  function advanceBall(time) {
    ball.x += ball.vx * time;
    ball.z += ball.vz * time;
    ball.y += ball.vy * time + GRAVITY * time ** 2 / 2;
    ball.vy += GRAVITY * time;
  }

  function landBall() {
    ball.y = BALL_R;
    markBounce();
    // Once a shot lands legally it stays playable beyond the lines.
    if (bounceCount) return awardPoint(lastHitter, "double bounce");
    const receiver = otherSide(lastHitter);
    if (sideOf(ball.z) !== receiver) return awardPoint(receiver, "short of net");
    if (!inCourt(ball.x, ball.z)) return awardPoint(receiver, "out");
    if (shotCount === 1) {
      if (Math.abs(ball.z) <= KITCHEN) return awardPoint(receiver, "serve in kitchen");
      const diagonal = serving === "you" ? -serveCourt() : serveCourt();
      if (ball.x * diagonal < 0) return awardPoint(receiver, "wrong service court");
    }
    bounceCount = 1;
    ball.vy *= -0.61;
    ball.vx *= 0.7;
    ball.vz *= 0.7;
    sfx.bounce();
    setStatus(rallyStatus());
  }

  function updateBall(dt) {
    if (phase === "serve") {
      placeServeBall();
      return;
    }

    if (!rallyLive) return;

    // Test crossings at the exact event time, even on a slow frame.
    const ground = timeToGround();
    const crossing = -ball.z / ball.vz;
    if (crossing > 0 && crossing <= Math.min(ground, dt) &&
        ball.y + ball.vy * crossing + GRAVITY * crossing ** 2 / 2 <= NET_H + BALL_R &&
        Math.abs(ball.x + ball.vx * crossing) <= COURT_W / 2 + 0.14 + BALL_R) {
      advanceBall(crossing);
      sfx.net();
      awardPoint(otherSide(lastHitter), "net");
    } else if (ground <= dt) {
      advanceBall(ground);
      landBall();
      if (rallyLive) advanceBall(dt - ground);
    } else {
      advanceBall(dt);
    }

    if (rallyLive && (Math.abs(ball.z) > HALF_L + 2.2 || Math.abs(ball.x) > COURT_W / 2 + 2.2)) {
      if (bounceCount) awardPoint(lastHitter, "unreturned");
      else awardPoint(otherSide(lastHitter), "out");
    }

  }

  function clampActor(actor) {
    const sign = actor === player ? 1 : -1;
    if (phase === "serve" && (actor === player ? "you" : "cpu") === serving) {
      const court = sign * serveCourt();
      actor.x = court * THREE.MathUtils.clamp(court * actor.x, 0.4, COURT_W / 2 - 0.4);
      actor.z = sign * THREE.MathUtils.clamp(sign * actor.z, HALF_L + 0.45, HALF_L + 1.7);
    } else {
      actor.x = THREE.MathUtils.clamp(actor.x, -COURT_W / 2 - 1.7, COURT_W / 2 + 1.7);
      actor.z = sign * THREE.MathUtils.clamp(sign * actor.z, 0.55, HALF_L + 1.7);
    }
  }

  function updateCpu(dt) {
    cpu.swing = Math.max(0, cpu.swing - dt);
    cpu.smash = Math.max(0, cpu.smash - dt);
    cpu.smashCooldown = Math.max(0, cpu.smashCooldown - dt);
    applyJumpPhysics(cpu, dt);
    cpuSwingTimer -= dt;
    if (!rallyLive || cpuSwingTimer > 0) {
      moveAthlete(cpu, 0, 0, cpuLevel.speed, dt, clampActor);
      if (phase === "serve" && serving === "cpu" && cpuSwingTimer <= 0) tryHit("cpu");
      return;
    }

    // Stay deep for the mandatory bounce, then recover toward the kitchen.
    const incoming = lastHitter === "you";
    let targetX = 0;
    let targetZ = shotCount === 1 ? -6.1 : -3.25;
    if (incoming) {
      const ground = timeToGround();
      const landingZ = ball.z + ball.vz * ground;
      if (mustBounce()) {
        targetX = ball.x + ball.vx * (ground + 0.12);
        targetZ = landingZ - 1.25;
      } else {
        const intercept = Math.max(0, Math.min(ground, (targetZ - ball.z) / ball.vz));
        targetX = ball.x + ball.vx * intercept;
        targetZ = Math.min(-KITCHEN - 0.35, ball.z + ball.vz * intercept - 0.55);
      }
    }
    const dx = targetX - cpu.x;
    const dz = targetZ - cpu.z;
    const len = Math.hypot(dx, dz);
    // Ease into the intercept instead of alternating full-speed steps around it.
    const strength = len > 0.04 ? 1 / Math.max(len, 0.54) : 0;
    moveAthlete(cpu, dx * strength, dz * strength, cpuLevel.speed, dt, clampActor);

    if (!incoming || cpuMissed || volleyFault(cpu) || !canReach("cpu")) return;
    if (bounceCount && ball.vy > 0 && ball.y < 0.45) return;
    // Roll once per opportunity, not once per frame within paddle range.
    cpuMissed = Math.random() < cpuLevel.missChance * (shotCount === 1 ? 0.45 : 1);
    if (cpuMissed) return;
    let kind = "hit";
    if (canReach("cpu", true) && Math.random() < cpuLevel.smashChance) kind = "smash";
    else if (bounceCount && Math.abs(cpu.z) < KITCHEN + 1.6 && Math.random() < 0.26) kind = "dink";
    else if ((Math.abs(cpu.x) > 2 || ball.y > 1.55) && Math.random() < 0.16) kind = "lob";
    tryHit("cpu", kind);
  }

  function syncActors(dt) {
    player.swing = Math.max(0, player.swing - dt);
    player.smash = Math.max(0, player.smash - dt);
    rival.group.visible = sceneMode !== "lobby";
    ballMesh.visible = sceneMode !== "lobby";
    ballMarker.visible = sceneMode !== "lobby";
    youPlate.sprite.visible = sceneMode !== "lobby";
    rivalPlate.sprite.visible = sceneMode !== "lobby";
    const playing = sceneMode === "match";
    const waiting = playing && phase === "serve";
    poseAthlete(you, player, dt, ball, parkTime, !playing, waiting && serving === "you",
      playing && rallyLive && lastHitter === "cpu");
    nearShadow.position.set(player.x, 0.032, player.z);
    nearShadow.material.opacity = 0.65 / (1 + player.y);
    farShadow.visible = ballShadow.visible = sceneMode !== "lobby";
    if (sceneMode === "lobby") return;
    poseAthlete(rival, cpu, dt, ball, parkTime, false, waiting && serving === "cpu",
      rallyLive && lastHitter === "you");
    farShadow.position.set(cpu.x, 0.032, cpu.z);
    farShadow.material.opacity = 0.65 / (1 + cpu.y);
    // Both the authoritative game and the guest render from the same ball state.
    ballMesh.position.set(ball.x, Math.max(ball.y, BALL_R), ball.z);
    ballMarker.position.set(ball.x, 0.034, ball.z);
    ballShadow.position.set(ball.x, 0.032, ball.z);
    ballShadow.material.opacity = 0.84 / (1 + ball.y);
    ballShadow.scale.setScalar(1 + ball.y * 0.34);
    if (phase === "rally") {
      ballMesh.rotation.x += dt * ball.vz * 1.5;
      ballMesh.rotation.z -= dt * ball.vx;
    }
    bounceTime = Math.max(0, bounceTime - dt);
    bounceMark.visible = bounceTime > 0;
    bounceMark.scale.setScalar(0.43 - bounceTime);
    bounceMark.material.opacity = bounceTime * 2.6;
    updateSmashFx(dt);
    if (lastServer !== serving) {
      lastServer = serving;
      onRoles?.(serving);
    }
  }

  function refreshNameplates() {
    youPlate.setText(playerName || "Player");
    rivalPlate.setText(opponentName || "CPU");
  }

  function setView(mode) {
    if (!viewOrder.includes(mode)) return;
    viewMode = mode;
    if (onView) onView(viewMode);
  }

  function getCameraDistance() {
    return cameraDistance;
  }

  function setCameraDistance(value) {
    cameraDistance = clampCameraDistance(value);
    saveCameraDistance(cameraDistance);
    syncCamera();
    return cameraDistance;
  }

  function refreshMaterials() {
    scene.traverse((object) => {
      const material = object.material;
      if (!material) return;
      const list = Array.isArray(material) ? material : [material];
      for (const item of list) item.needsUpdate = true;
    });
  }

  function applyGraphics() {
    pixelRatio = pixelRatioFor(graphicsLevel);
    const shadows = graphicsLevel !== "low";
    renderer.shadowMap.enabled = shadows;
    sun.castShadow = shadows;
    const shadowSize = shadowSizeFor(graphicsLevel);
    if (sun.shadow.mapSize.x !== shadowSize) {
      sun.shadow.mapSize.set(shadowSize, shadowSize);
      if (sun.shadow.map) {
        sun.shadow.map.dispose();
        sun.shadow.map = null;
      }
    }
    renderer.toneMapping =
      graphicsLevel === "low" ? THREE.NoToneMapping : THREE.ACESFilmicToneMapping;
    refreshMaterials();
    resize();
  }

  function getGraphics() {
    return graphicsLevel;
  }

  function setGraphics(level) {
    graphicsLevel = clampGraphics(level);
    saveGraphics(graphicsLevel);
    applyGraphics();
    return graphicsLevel;
  }

  function getFrameRate() {
    return frameRateCap;
  }

  function setFrameRate(value) {
    frameRateCap = clampFrameRate(value);
    saveFrameRate(frameRateCap);
    lastTickAt = 0;
    return frameRateCap;
  }

  function getFps() {
    return currentFps;
  }

  function cycleView() {
    const next = viewOrder[(viewOrder.indexOf(viewMode) + 1) % viewOrder.length];
    setView(next);
  }

  function syncCamera() {
    if (sceneMode === "lobby") {
      const nearFar = cameraDistance;
      if (preview) {
        const head = preview.portrait;
        const dist = THREE.MathUtils.lerp(head ? 1.15 : 2.45, head ? 1.95 : 4.45, nearFar);
        camera.position.set(0, head ? 1.86 : 1.32, player.z + dist);
        camera.lookAt(0, head ? 1.76 : 1.03, player.z);
      } else {
        const sway = reducedMotion.matches ? 0 : Math.sin(clock.elapsedTime * 0.35) * 0.12;
        const dist = THREE.MathUtils.lerp(
          camera.aspect < 1 ? 2.05 : 2.25,
          camera.aspect < 1 ? 3.45 : 4.15,
          nearFar
        );
        camera.position.set(0.83 + sway, 1.42, player.z + dist);
        camera.lookAt(0, 0.99, player.z);
      }
      return;
    }
    const lookY = 1.15 + player.y * 0.45;
    const nearFar = cameraDistance;
    if (viewMode === "front") {
      const frontDist = THREE.MathUtils.lerp(2.0, 4.8, nearFar);
      camera.position.set(
        player.x * 0.25 + Math.sin(player.yaw) * 0.8,
        THREE.MathUtils.clamp(THREE.MathUtils.lerp(3.8, 5.4, nearFar) - player.pitch * 1.4, 3.2, 6.6),
        -HALF_L - frontDist
      );
      camera.lookAt(player.x, lookY, player.z - 0.4);
      if (camShake > 0) {
        camera.position.x += (Math.random() - 0.5) * camShake;
        camera.position.y += (Math.random() - 0.5) * camShake * 0.55;
      }
      return;
    }
    if (viewMode === "side") {
      const sideDist = THREE.MathUtils.lerp(8.4, 16.8, nearFar);
      camera.position.set(
        COURT_W / 2 + sideDist,
        THREE.MathUtils.clamp(THREE.MathUtils.lerp(5.4, 7.4, nearFar) - player.pitch * 1.2, 4.8, 8.2),
        player.z * 0.25 + player.yaw
      );
      camera.lookAt(0, 1.15, player.z * 0.15);
      if (camShake > 0) {
        camera.position.x += (Math.random() - 0.5) * camShake;
        camera.position.y += (Math.random() - 0.5) * camShake * 0.55;
      }
      return;
    }

    const backDist = THREE.MathUtils.lerp(4.0, 8.8, nearFar);
    const height = THREE.MathUtils.clamp(
      THREE.MathUtils.lerp(4.6, 6.6, nearFar) - player.pitch * 1.8,
      3.6,
      8.0
    );
    camera.position.set(
      player.x * 0.35 + Math.sin(player.yaw) * 1.2,
      height,
      player.z + backDist
    );
    camera.lookAt(player.x * 0.25, lookY, player.z - 3.4);
    if (camShake > 0) {
      camera.position.x += (Math.random() - 0.5) * camShake;
      camera.position.y += (Math.random() - 0.5) * camShake * 0.55;
    }
  }

  function handleHitInput(who, actions, dt) {
    const actor = who === "you" ? player : cpu;
    actor.smashCooldown = Math.max(0, actor.smashCooldown - dt);
    if (phase === "serve") {
      if (serving !== who) return;
      if (actions.swing) tryHit(who);
      else if ((actions.smash || actions.dink || actions.lob) && who === "you") setStatus(serveStatus());
      return;
    }
    if (!rallyLive || lastHitter === who) return;

    actor.swingBuffer = actions.swing ? HIT_BUFFER : Math.max(0, actor.swingBuffer - dt);
    actor.smashBuffer = actions.smash && actor.smashCooldown <= 0
      ? SMASH_BUFFER : Math.max(0, actor.smashBuffer - dt);
    actor.dinkBuffer = actions.dink ? HIT_BUFFER : Math.max(0, (actor.dinkBuffer || 0) - dt);
    actor.lobBuffer = actions.lob ? HIT_BUFFER : Math.max(0, (actor.lobBuffer || 0) - dt);
    // Only a direct, in-range swing can fault. An early tap may wait for
    // the bounce, but must never create an automatic illegal volley.
    const fault = volleyFault(actor);
    if ((actor.smashBuffer > 0 && (!fault || actions.smash) && tryHit(who, "smash")) ||
        (actor.lobBuffer > 0 && (!fault || actions.lob) && tryHit(who, "lob")) ||
        (actor.dinkBuffer > 0 && (!fault || actions.dink) && tryHit(who, "dink")) ||
        (actor.swingBuffer > 0 && (!fault || actions.swing) && tryHit(who))) {
      actor.swingBuffer = actor.smashBuffer = actor.dinkBuffer = actor.lobBuffer = 0;
    } else if (who === "you" && (actions.swing || actions.smash || actions.dink || actions.lob)) {
      if (fault) setStatus(rallyStatus());
      else if (actions.smash && actor.smashCooldown > 0) setStatus("Smash cooling down");
      else if (actions.smash && ball.y < 0.75) setStatus("Low ball · use Hit");
      else setStatus("Move closer to the ball");
    }
  }

  function consumeControl(name) {
    return typeof controls[name] === "function" ? Boolean(controls[name]()) : false;
  }

  function captureLocalActions() {
    const look = typeof controls.consumeLook === "function"
      ? controls.consumeLook()
      : { yaw: 0, pitch: 0 };
    const move = typeof controls.getMove === "function"
      ? controls.getMove()
      : { x: 0, z: 0 };
    const swing = consumeControl("consumeSwing");
    const jump = consumeControl("consumeJump");
    const smash = consumeControl("consumeSmash");
    const dink = consumeControl("consumeDink");
    const lob = consumeControl("consumeLob");
    const view = consumeControl("consumeViewCycle");
    return { look, move, swing, jump, smash, dink, lob, view };
  }

  function applyYouControl(actions, dt) {
    player.yaw = THREE.MathUtils.clamp(player.yaw + actions.look.yaw, -0.7, 0.7);
    player.pitch = THREE.MathUtils.clamp(player.pitch + actions.look.pitch, -0.4, 0.45);
    moveAthlete(player, actions.move.x, actions.move.z, PLAYER_SPEED, dt, clampActor);
    if (actions.jump && player.y <= 0.001 && rallyLive) {
      player.vy = JUMP_SPEED;
      sfx.jump();
    }
    applyJumpPhysics(player, dt);
    if (actions.view) cycleView();
    handleHitInput("you", actions, dt);
    updateSkillHud();
  }

  function updateRemote(dt) {
    cpu.swing = Math.max(0, cpu.swing - dt);
    cpu.smash = Math.max(0, cpu.smash - dt);
    cpu.yaw = THREE.MathUtils.clamp(cpu.yaw + remoteInput.yaw, -0.7, 0.7);
    cpu.pitch = THREE.MathUtils.clamp(cpu.pitch + remoteInput.pitch, -0.4, 0.45);
    remoteInput.yaw = 0;
    remoteInput.pitch = 0;
    moveAthlete(cpu, -remoteInput.x, -remoteInput.z, PLAYER_SPEED, dt, clampActor);
    if (remoteInput.jump && cpu.y <= 0.001 && rallyLive) cpu.vy = JUMP_SPEED;
    remoteInput.jump = false;
    applyJumpPhysics(cpu, dt);
    handleHitInput("cpu", remoteInput, dt);
    remoteInput.swing = remoteInput.smash = remoteInput.dink = remoteInput.lob = false;
  }

  function packActor(actor) {
    return {
      x: actor.x,
      y: actor.y || 0,
      z: actor.z,
      vx: actor.vx,
      vz: actor.vz,
      vy: actor.vy || 0,
      yaw: actor.yaw || 0,
      pitch: actor.pitch || 0,
      inKitchen: actor.inKitchen,
      volleyTime: actor.volleyTime,
      facing: actor.facing,
      swing: actor.swing,
      hitSide: actor.hitSide,
      hitHeight: actor.hitHeight,
      smash: actor.smash,
      smashCooldown: actor.smashCooldown || 0,
      shotKind: actor.shotKind || "hit",
      walkTime: actor.walkTime || 0,
      moving: actor.moving,
      moveX: actor.moveX || 0,
    };
  }

  function sendSnapshot() {
    if (!net || netRole !== "host") return;
    net.send({
      t: "state",
      youScore,
      cpuScore,
      phase,
      serving,
      lastHitter,
      shotCount,
      bounceCount,
      pointReason,
      pointScored,
      pointTimer,
      matchOver,
      count: countdownShown,
      countdown,
      status: statusText,
      ball: { ...ball },
      shotKind: lastShotKind,
      player: packActor(player),
      cpu: packActor(cpu),
    });
  }

  let lastGuestVy = 0;
  let lastGuestYouSwing = 0;
  let lastGuestCpuSwing = 0;
  let lastGuestPhase = "serve";

  function applySnapshot(data) {
    snapshot = data;
    lastSnapAt = performance.now();
    youScore = data.cpuScore;
    cpuScore = data.youScore;
    phase = data.phase;
    serving = otherSide(data.serving);
    rallyLive = phase === "rally";
    lastHitter = data.lastHitter ? otherSide(data.lastHitter) : null;
    shotCount = data.shotCount ?? 0;
    bounceCount = data.bounceCount ?? 0;
    pointScored = data.pointScored ?? true;
    pointReason = data.pointReason ?? "rally over";
    pointTimer = data.pointTimer ?? 1;
    matchOver = data.matchOver;
    Object.assign(ball, data.ball);
    ball.x *= -1;
    ball.z *= -1;
    ball.vx *= -1;
    ball.vz *= -1;
    mirrorActor(player, data.cpu);
    mirrorActor(cpu, data.player);
    if (player.swing > 0.2 && lastGuestYouSwing <= 0.2) {
      const kind = player.shotKind || (player.smash > 0.2 ? "smash" : data.shotKind) || "hit";
      playShotFx(kind);
      playShotSound(kind);
    }
    if (cpu.swing > 0.2 && lastGuestCpuSwing <= 0.2) {
      const kind = cpu.shotKind || (cpu.smash > 0.2 ? "smash" : data.shotKind) || "hit";
      playShotFx(kind);
      playShotSound(kind);
    }
    if (lastGuestVy < -0.4 && ball.vy > 0.2 && ball.y < 0.45) {
      markBounce();
      sfx.bounce();
    }
    if (phase === "point" && lastGuestPhase !== "point") {
      if (pointReason === "net") sfx.net();
      clearSmashFx();
      crowd.cheer();
      sfx.point(serving === "you");
      sfx.cheer();
    }
    if (matchOver && running) {
      if (youScore >= cpuScore) sfx.win();
      else sfx.lose();
    }
    lastGuestVy = ball.vy;
    lastGuestYouSwing = player.swing || 0;
    lastGuestCpuSwing = cpu.swing || 0;
    lastGuestPhase = phase;
    onScore(youScore, cpuScore);
    // Host prompts and names are from the opposite perspective.
    if (phase === "count") {
      const next = data.count || 1;
      if (next !== countdownShown) sfx.count(next);
      countdownShown = next;
      countdown = data.countdown ?? countdown;
      setCountdown(next);
      setStatus(data.status || "Get ready");
    } else {
      countdown = 0;
      countdownShown = 0;
      setCountdown(null);
      if (phase === "serve") setStatus(serveStatus());
      else if (phase === "point") setStatus(pointStatus());
      else setStatus(lastHitter ? rallyStatus() : "Rally");
    }
    if (matchOver && running) {
      running = false;
      controls.releaseLook();
      onWin(youScore >= cpuScore, youScore, cpuScore);
    }
  }

  function mirrorActor(actor, remote) {
    Object.assign(actor, remote);
    actor.x = -remote.x;
    actor.z = -remote.z;
    actor.moveX = -remote.moveX;
    actor.vx = -(remote.vx ?? remote.moveX * PLAYER_SPEED);
    actor.vz = -(remote.vz ?? 0);
    actor.facing = remote.facing + Math.PI;
  }

  function handleNetMessage(msg) {
    if (!msg || typeof msg !== "object") return;
    if (msg.t === "look" && !receivedLook && net) {
      receivedLook = true;
      rival = replaceAthlete(rival, normalizeLook(msg.look), rivalPlate);
      // A relay may have missed our first message before its handler was ready.
      if (!msg.reply) net.send({ t: "look", look, reply: true });
      return;
    }
    if (msg.t === "in" && netRole === "host") {
      remoteInput.x = Number.isFinite(msg.x) ? THREE.MathUtils.clamp(msg.x, -1, 1) : 0;
      remoteInput.z = Number.isFinite(msg.z) ? THREE.MathUtils.clamp(msg.z, -1, 1) : 0;
      remoteInput.yaw += msg.yaw || 0;
      remoteInput.pitch += msg.pitch || 0;
      if (msg.swing) remoteInput.swing = true;
      if (msg.jump) remoteInput.jump = true;
      if (msg.smash) remoteInput.smash = true;
      if (msg.dink) remoteInput.dink = true;
      if (msg.lob) remoteInput.lob = true;
      return;
    }
    if (msg.t === "state" && netRole === "guest") {
      applySnapshot(msg);
      return;
    }
    if (msg.t === "ping") return;
    if (msg.t === "bye") {
      fallbackToCpu("Opponent left · playing CPU");
    }
  }

  function fallbackToCpu(reason) {
    if (disconnectHandled || matchKind !== "online" || matchOver) return;
    disconnectHandled = true;
    matchKind = "cpu";
    netRole = null;
    opponentName = "CPU";
    lastServer = null;
    rival = replaceAthlete(rival, botLook, rivalPlate);
    cpu.yaw = 0;
    cpuMissed = false;
    cpuSwingTimer = phase === "serve" ? cpuLevel.serveDelay : 0;
    // With a legacy peer there is no trustworthy bounce history to resume.
    if (rallyLive && !lastHitter) resetBallForServe();
    refreshNameplates();
    if (onOpponent) onOpponent(opponentName);
    onScore(youScore, cpuScore);
    if (reason) setStatus(reason);
    if (net) {
      try {
        net.close();
      } catch {
        /* already closed */
      }
      net = null;
    }
  }

  function applyBall() {
    const ball = ballLook(currentBall);
    ballMesh.material.color.setHex(ball.color);
    ballMesh.material.emissive.setHex(ball.emissive);
    ballMarker.material.color.setHex(ball.marker);
  }

  function applyMap() {
    const club = currentMap === "club";
    const sky = scene.userData.sky;
    if (sky?.material?.uniforms) {
      sky.material.uniforms.topColor.value.setHex(club ? 0x2a3d4a : 0x4f97c8);
      sky.material.uniforms.bottomColor.value.setHex(club ? 0x8aa0a8 : 0xd7ecf6);
    }
    scene.background.setHex(club ? 0x6d838c : 0x8ec4de);
    if (scene.userData.clouds) scene.userData.clouds.visible = !club;
    if (scene.userData.grass) scene.userData.grass.visible = !club;
    indoorFloor.visible = club;
    for (const child of scene.children) {
      if (child.userData?.parkGround) child.visible = !club;
    }
    for (const item of parkDecor) item.visible = !club;
    const courtFill = club ? "#2f7a4a" : "#2b6f96";
    const kitchenFill = club ? "#1f5c38" : "#459bc0";
    const kitchenText = club ? "CLUB COURT" : "ORMOC ATHLETE";
    if (scene.userData.court) {
      scene.userData.court.material.map?.dispose();
      scene.userData.court.material.map = createCourtTexture(courtFill);
      scene.userData.court.material.needsUpdate = true;
    }
    if (scene.userData.kitchens) {
      const kitchenMap = createKitchenTexture(kitchenFill, kitchenText);
      for (const kitchen of scene.userData.kitchens) {
        if (kitchen.material.map && kitchen.material.map !== kitchenMap) kitchen.material.map.dispose();
        kitchen.material.map = kitchenMap;
        kitchen.material.needsUpdate = true;
      }
    }
    matchFog.color.setHex(club ? 0x8aa0a8 : 0xb7d4e4);
    lobbyFog.color.setHex(club ? 0x7f969c : 0xb2d6d4);
    if (scene.fog) scene.fog.color.copy(scene.fog === matchFog ? matchFog.color : lobbyFog.color);
  }

  function enterLobby() {
    scene.fog = lobbyFog;
    clearSmashFx();
    bounceMark.visible = false;
    bounceTime = 0;
    sceneMode = "lobby";
    matchKind = "cpu";
    netRole = null;
    running = false;
    matchOver = false;
    countdown = 0;
    countdownShown = 0;
    setCountdown(null);
    disconnectHandled = false;
    snapshot = null;
    if (net) {
      try {
        net.send({ t: "bye" });
        net.close();
      } catch {
        /* lobby still opens if the socket is already gone */
      }
      net = null;
    }
    player.x = 0;
    player.y = 0;
    player.z = 2.15;
    player.facing = Math.PI;
    resetMovement(player);
    player.swing = 0;
    player.smash = 0;
    rival.group.visible = false;
    ballMesh.visible = false;
    ballMarker.visible = false;
    controls.releaseLook();
    syncCamera();
  }

  let lastTickAt = 0;
  let fpsMeterFrames = 0;
  let fpsMeterTime = 0;
  let currentFps = 0;
  let hidden = document.hidden;

  document.addEventListener("visibilitychange", () => {
    hidden = document.hidden;
    if (!hidden) {
      clock.getDelta();
      lastTickAt = 0;
    }
  });

  function tick(now = performance.now()) {
    raf = requestAnimationFrame(tick);
    try {
      if (hidden) return;
      if (frameRateCap > 0 && lastTickAt) {
        const minDelta = 1000 / frameRateCap;
        if (now - lastTickAt < minDelta - 1) return;
      }
      lastTickAt = now;
      const dt = Math.min(clock.getDelta(), 0.05);
      fpsMeterFrames += 1;
      fpsMeterTime += dt;
      if (fpsMeterTime >= 0.5) {
        currentFps = fpsMeterFrames / fpsMeterTime;
        fpsMeterFrames = 0;
        fpsMeterTime = 0;
      }

      if (sceneMode === "lobby") {
        player.facing = preview?.angle ?? 0.35;
      } else if (running && !matchOver) {
        if (phase === "count" && netRole !== "guest") {
          const actions = captureLocalActions();
          applyYouControl({
            ...actions,
            move: { x: 0, z: 0 },
            swing: false,
            jump: false,
            smash: false,
            dink: false,
            lob: false,
          }, dt);
          updateCountdown(dt);
          if (matchKind === "online" && netRole === "host") {
            snapSendTimer -= dt;
            if (snapSendTimer <= 0) {
              snapSendTimer = 1 / 24;
              sendSnapshot();
            }
          }
        } else if (netRole === "guest") {
          const actions = captureLocalActions();
          if (actions.view) cycleView();
          if (phase !== "count") {
            if (actions.swing) pendingGuestSwing = true;
            if (actions.jump) pendingGuestJump = true;
            if (actions.smash) pendingGuestSmash = true;
            if (actions.dink) pendingGuestDink = true;
            if (actions.lob) pendingGuestLob = true;
          }
          pendingGuestYaw += actions.look.yaw;
          pendingGuestPitch += actions.look.pitch;
          inputSendTimer -= dt;
          if (net && inputSendTimer <= 0) {
            inputSendTimer = 1 / 30;
            net.send({
              t: "in",
              x: actions.move.x,
              z: actions.move.z,
              yaw: pendingGuestYaw,
              pitch: pendingGuestPitch,
              swing: pendingGuestSwing,
              jump: pendingGuestJump,
              smash: pendingGuestSmash,
              dink: pendingGuestDink,
              lob: pendingGuestLob,
            });
            pendingGuestSwing = false;
            pendingGuestJump = false;
            pendingGuestSmash = false;
            pendingGuestDink = false;
            pendingGuestLob = false;
            pendingGuestYaw = 0;
            pendingGuestPitch = 0;
          }
          updateSkillHud();
          if (performance.now() - lastSnapAt > 15000) {
            fallbackToCpu("Connection lost · playing CPU");
          }
        } else {
          const actions = captureLocalActions();
          applyYouControl(actions, dt);
          if (matchKind === "online" && netRole === "host") updateRemote(dt);
          else updateCpu(dt);
          updateBall(dt);
          trackPlay(player, ball, rallyLive, dt);
          trackPlay(cpu, ball, rallyLive, dt);
          if (phase === "point" && !matchOver) {
            pointTimer -= dt;
            if (pointTimer <= 0) resetBallForServe();
          }
          if (matchKind === "online" && netRole === "host") {
            snapSendTimer -= dt;
            if (snapSendTimer <= 0 || matchOver) {
              snapSendTimer = 1 / 24;
              sendSnapshot();
            }
          }
        }
      } else if (netRole === "guest" && snapshot) {
        applyJumpPhysics(player, dt);
      }

      camShake = Math.max(0, camShake - dt);
      const parkDt = reducedMotion.matches ? 0 : dt;
      parkTime += parkDt;
      syncActors(dt);
      syncCamera();
      if (currentMap === "park") {
        updateTrees(parkDt);
        updateTraffic(parkDt);
      }
      crowd.update(parkDt, parkTime, camera, sceneMode === "match", ball);
      for (const wall of scene.userData.fences) {
        const { x, z } = wall.position;
        wall.visible = x ? camera.position.x * x < x * x : camera.position.z * z < z * z;
      }
      renderer.render(scene, camera);
    } catch (error) {
      console.error(error);
    }
  }

  function resetMatch() {
    lastServer = null;
    bounceTime = 0;
    youScore = 0;
    cpuScore = 0;
    serving = netRole === "guest" ? "cpu" : "you";
    matchOver = false;
    snapshot = null;
    lastGuestVy = lastGuestYouSwing = lastGuestCpuSwing = 0;
    lastGuestPhase = "serve";
    remoteInput.x = remoteInput.z = remoteInput.yaw = remoteInput.pitch = 0;
    remoteInput.jump = remoteInput.swing = remoteInput.smash = remoteInput.dink = remoteInput.lob = false;
    player.x = 0;
    player.y = 0;
    player.vy = 0;
    player.z = 5.4;
    player.yaw = 0;
    player.pitch = 0;
    player.smashCooldown = 0;
    player.swing = 0;
    player.smash = 0;
    player.moveX = 0;
    clearSmashFx();
    cpu.x = 0;
    cpu.y = 0;
    cpu.vy = 0;
    cpu.z = -5.4;
    cpu.yaw = 0;
    cpu.pitch = 0;
    cpu.smashCooldown = 0;
    lastSnapAt = performance.now();
    snapSendTimer = 0;
    inputSendTimer = 0;
    pendingGuestSwing = false;
    pendingGuestJump = false;
    pendingGuestSmash = false;
    pendingGuestDink = false;
    pendingGuestLob = false;
    pendingGuestYaw = 0;
    pendingGuestPitch = 0;
    onScore(0, 0);
    resetBallForServe();
    beginCountdown();
    syncCamera();
  }

  window.addEventListener("resize", resize);
  resize();
  enterLobby();
  refreshNameplates();
  tick();

  const api = {
    enterLobby,
    setLook(next) {
      if (sceneMode !== "lobby") return;
      look = normalizeLook(next);
      you = replaceAthlete(you, look, youPlate, true);
    },
    getMap() {
      return currentMap;
    },
    setMap(id) {
      currentMap = id === "club" ? "club" : "park";
      applyMap();
      return currentMap;
    },
    getPaddle() {
      return currentPaddle;
    },
    setPaddle(id) {
      currentPaddle = paddleLook(id).id;
      you = replaceAthlete(you, look, youPlate, true);
      return currentPaddle;
    },
    getBall() {
      return currentBall;
    },
    setBall(id) {
      currentBall = ballLook(id).id;
      applyBall();
      return currentBall;
    },
    preview(frame) {
      const reframe = ["width", "height", "x", "y", "portrait"].some(key => frame?.[key] !== preview?.[key]);
      preview = frame;
      if (reframe) resize();
    },
    setNames(you, rival) {
      playerName = you || "You";
      opponentName = rival || "CPU";
      refreshNameplates();
    },
    start(options = {}) {
      if (options.map) currentMap = options.map === "club" ? "club" : "park";
      if (options.paddle) currentPaddle = paddleLook(options.paddle).id;
      if (options.ball) currentBall = ballLook(options.ball).id;
      applyMap();
      applyBall();
      scene.fog = matchFog;
      if (net && net !== options.net) {
        const previous = net;
        net = null;
        previous.close();
      }
      receivedLook = false;
      const alternate = look.color === 1 ? 2 : 1;
      rival = replaceAthlete(rival, { ...botLook, color: alternate }, rivalPlate);
      you = replaceAthlete(you, look, youPlate, true);
      sceneMode = "match";
      matchKind = options.mode === "online" ? "online" : "cpu";
      cpuLevel = CPU_LEVELS[options.difficulty] || CPU_LEVELS.hard;
      netRole = options.role || null;
      net = options.net || null;
      opponentName = options.opponentName || (matchKind === "online" ? "Rival" : "CPU");
      playerName = options.playerName || playerName;
      refreshNameplates();
      disconnectHandled = false;
      resetMatch();
      updateSkillHud();
      running = true;
      clock.getDelta();
      sfx.unlock();
      sfx.start();
      controls.requestLook();
      // Register after reset: onMessage can synchronously drain queued states.
      if (net) {
        const connection = net;
        connection.onClose(() => {
          if (net === connection) fallbackToCpu("Connection lost · playing CPU");
        });
        connection.send({ t: "look", look });
        connection.onMessage((message) => {
          if (net === connection && !matchOver) handleNetMessage(message);
        });
      }
      if (netRole === "host") sendSnapshot();
    },
    restart() {
      resetMatch();
      sceneMode = "match";
      running = true;
      sfx.unlock();
      sfx.start();
      controls.requestLook();
    },
    fallbackToCpu,
    getState() {
      return {
        youScore,
        cpuScore,
        phase,
        count: countdownShown,
        serving,
        lastHitter,
        lastShotKind,
        shotCount,
        bounceCount,
        mustBounce: rallyLive && mustBounce(),
        pointReason,
        pointScored,
        ball: { ...ball },
        player: packActor(player),
        cpu: packActor(cpu),
        camera: { x: camera.position.x, y: camera.position.y, z: camera.position.z },
        viewMode,
        running,
        matchOver,
        pixelRatio,
        graphics: graphicsLevel,
        frameRate: frameRateCap,
        fps: currentFps,
        map: currentMap,
        paddle: currentPaddle,
        ball: currentBall,
        calls: renderer.info.render.calls,
        triangles: renderer.info.render.triangles,
      };
    },
    setView,
    cycleView,
    getCameraDistance,
    setCameraDistance,
    getGraphics,
    setGraphics,
    getFrameRate,
    setFrameRate,
    getFps,
    debugSwing() {
      controls.queueSwing?.();
    },
    debugJump() {
      controls.queueJump?.();
    },
    debugSmash() {
      controls.queueSmash?.();
    },
    debugDink() {
      controls.queueDink?.();
    },
    debugLob() {
      controls.queueLob?.();
    },
    dispose() {
      running = false;
      you.dispose();
      rival.dispose();
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
      renderer.dispose();
    },
  };

  window.__pickleCourt = api;
  return api;
}

function shadowTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext("2d");
  const shade = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  shade.addColorStop(0, "#041b22");
  shade.addColorStop(0.48, "#041b2280");
  shade.addColorStop(1, "#041b2200");
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(canvas);
}

function pickleballTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, 512, 256);
  // Compensate for the sphere's UV compression toward its poles.
  [4, 7, 9, 9, 7, 4].forEach((count, row) => {
    const latitude = (row + 1) * Math.PI / 7;
    for (let i = 0; i < count; i++) {
      const x = (i + (row % 2 ? 0.28 : 0.72)) * 512 / count;
      ctx.beginPath();
      ctx.ellipse(x, latitude * 256 / Math.PI, 10 / Math.sin(latitude), 10, 0, 0, Math.PI * 2);
      ctx.fillStyle = "#213911";
      ctx.fill();
    }
  });
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

function buildCourt(scene) {
  const sky = createSky();
  const clouds = createClouds();
  scene.add(sky);
  scene.add(clouds);
  scene.userData.sky = sky;
  scene.userData.clouds = clouds;

  const grassMat = new THREE.MeshLambertMaterial({
    map: createGrassTexture(),
  });
  const grass = new THREE.Mesh(new THREE.PlaneGeometry(180, 180), grassMat);
  grass.rotation.x = -Math.PI / 2;
  grass.receiveShadow = true;
  scene.add(grass);
  scene.userData.grass = grass;

  addParkGround(scene, COURT_W, COURT_L);
  if (!LOW_POWER) addGrassTufts(scene, COURT_W, HALF_L);

  const court = new THREE.Mesh(
    new THREE.PlaneGeometry(COURT_W, COURT_L),
    new THREE.MeshLambertMaterial({
      map: createCourtTexture("#2b6f96"),
    })
  );
  court.rotation.x = -Math.PI / 2;
  court.position.y = 0.012;
  court.receiveShadow = true;
  scene.add(court);
  scene.userData.court = court;

  const kitchenMat = new THREE.MeshLambertMaterial({ map: createKitchenTexture("#459bc0", "ORMOC ATHLETE") });
  const kitchenGeo = new THREE.PlaneGeometry(COURT_W, KITCHEN);
  scene.userData.kitchens = [];
  for (const sign of [-1, 1]) {
    const kitchen = new THREE.Mesh(kitchenGeo, kitchenMat);
    kitchen.rotation.x = -Math.PI / 2;
    kitchen.position.set(0, 0.016, sign * (KITCHEN / 2));
    kitchen.receiveShadow = true;
    scene.add(kitchen);
    scene.userData.kitchens.push(kitchen);
  }

  const lineGeo = mergeSimple([
    { geometry: new THREE.BoxGeometry(COURT_W, 0.01, 0.05), y: 0.022 },
    { geometry: new THREE.BoxGeometry(COURT_W, 0.01, 0.05), y: 0.022, z: HALF_L },
    { geometry: new THREE.BoxGeometry(COURT_W, 0.01, 0.05), y: 0.022, z: -HALF_L },
    { geometry: new THREE.BoxGeometry(0.05, 0.01, COURT_L), x: COURT_W / 2, y: 0.022 },
    { geometry: new THREE.BoxGeometry(0.05, 0.01, COURT_L), x: -COURT_W / 2, y: 0.022 },
    { geometry: new THREE.BoxGeometry(COURT_W, 0.01, 0.04), y: 0.022, z: KITCHEN },
    { geometry: new THREE.BoxGeometry(COURT_W, 0.01, 0.04), y: 0.022, z: -KITCHEN },
    { geometry: new THREE.BoxGeometry(0.04, 0.01, HALF_L - KITCHEN), y: 0.022, z: (KITCHEN + HALF_L) / 2 },
    { geometry: new THREE.BoxGeometry(0.04, 0.01, HALF_L - KITCHEN), y: 0.022, z: -(KITCHEN + HALF_L) / 2 },
  ]);
  scene.add(new THREE.Mesh(lineGeo, new THREE.MeshLambertMaterial({ color: 0xf7f4ea })));

  addNet(scene);
  addFence(scene);
  addParkProps(scene);
}

function createSky() {
  const uniforms = {
    topColor: { value: new THREE.Color(0x4f97c8) },
    bottomColor: { value: new THREE.Color(0xd7ecf6) },
    offset: { value: 8 },
    exponent: { value: 0.7 },
  };
  const material = new THREE.ShaderMaterial({
    uniforms,
    side: THREE.BackSide,
    depthWrite: false,
    vertexShader: `
      varying vec3 vWorldPosition;
      void main() {
        vec4 worldPosition = modelMatrix * vec4(position, 1.0);
        vWorldPosition = worldPosition.xyz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 topColor;
      uniform vec3 bottomColor;
      uniform float offset;
      uniform float exponent;
      varying vec3 vWorldPosition;
      void main() {
        float h = normalize(vWorldPosition + vec3(0.0, offset, 0.0)).y;
        gl_FragColor = vec4(mix(bottomColor, topColor, max(pow(max(h, 0.0), exponent), 0.0)), 1.0);
      }
    `,
  });
  return new THREE.Mesh(new THREE.SphereGeometry(70, 24, 16), material);
}

function createClouds() {
  const group = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.88,
  });
  const puffGeo = mergeSimple([
    { geometry: new THREE.SphereGeometry(1.4, 8, 6) },
    { geometry: new THREE.SphereGeometry(1.1, 8, 6), x: 1.1, y: 0.15, z: 0.2 },
    { geometry: new THREE.SphereGeometry(1.0, 8, 6), x: -1.0, y: 0.1, z: -0.15 },
    { geometry: new THREE.SphereGeometry(0.9, 8, 6), x: 0.2, y: 0.45, z: 0.1 },
  ]);
  const spots = [
    [-16, 16, -22, 1.8],
    [12, 18, -26, 2.2],
    [-4, 17, 24, 1.6],
    [20, 15, 10, 1.9],
    [-22, 14, 8, 1.5],
  ];
  for (const [x, y, z, s] of spots) {
    const cloud = new THREE.Mesh(puffGeo, mat);
    cloud.position.set(x, y, z);
    cloud.scale.setScalar(s);
    group.add(cloud);
  }
  return group;
}

function createKitchenTexture(fill = "#459bc0", text = "ORMOC ATHLETE") {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = fill;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Stretch the paint along the court to keep it legible from the baseline.
  ctx.font = 'italic 900 100px "Arial Black", Arial, sans-serif';
  const metrics = ctx.measureText(text);
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.scale(760 / metrics.width, 192 / (metrics.actualBoundingBoxAscent + metrics.actualBoundingBoxDescent));
  ctx.fillStyle = "#f7f4ea";
  ctx.fillText(text, -metrics.width / 2, (metrics.actualBoundingBoxAscent - metrics.actualBoundingBoxDescent) / 2);

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

function createCourtTexture(fill = "#2b6f96") {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = fill;
  ctx.fillRect(0, 0, 256, 512);
  for (let i = 0; i < 900; i += 1) {
    ctx.fillStyle = `rgba(255,255,255,${Math.random() * 0.05})`;
    ctx.fillRect(Math.random() * 256, Math.random() * 512, 2, 2);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function addNet(scene) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 32;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, 32, 3);
  ctx.fillRect(0, 0, 3, 32);
  const weave = new THREE.CanvasTexture(canvas);
  weave.wrapS = weave.wrapT = THREE.RepeatWrapping;
  weave.repeat.set(120, 16);
  const net = new THREE.Mesh(
    new THREE.PlaneGeometry(COURT_W + 0.2, NET_H - 0.05),
    new THREE.MeshBasicMaterial({
      map: weave,
      color: 0x1c2428,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  net.position.set(0, (NET_H + 0.01) / 2, 0);
  scene.add(net);

  const tape = new THREE.Mesh(
    new THREE.BoxGeometry(COURT_W + 0.28, 0.05, 0.05),
    new THREE.MeshLambertMaterial({ color: 0xf4f1e6 })
  );
  tape.position.set(0, NET_H, 0);
  scene.add(tape);

  const postMat = new THREE.MeshLambertMaterial({ color: 0xcfd6dc });
  for (const x of [-COURT_W / 2 - 0.12, COURT_W / 2 + 0.12]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 1.08, 8), postMat);
    post.position.set(x, 0.54, 0);
    post.castShadow = true;
    scene.add(post);
  }
}

function addFence(scene) {
  const postMat = new THREE.MeshLambertMaterial({ color: 0x6d767c });
  const meshMat = new THREE.MeshBasicMaterial({
    color: 0x9aa3a8,
    transparent: true,
    opacity: 0.095,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const halfW = COURT_W / 2 + 2.3;
  const halfL = HALF_L + 2.3;
  const height = 2.4;

  // Each side can disappear independently when a camera moves outside the court.
  scene.userData.fences = [];
  const pole = new THREE.CylinderGeometry(0.03, 0.035, height, 6);
  for (const [x, z] of [[0, -halfL], [0, halfL], [-halfW, 0], [halfW, 0]]) {
    const width = 2 * (x ? halfL : halfW);
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(width, height), meshMat);
    wall.position.set(x, height / 2, z);
    if (x) wall.rotation.y = Math.PI / 2;
    const count = Math.ceil(width / 2.5);
    const posts = new THREE.InstancedMesh(pole, postMat, count + 1);
    for (let i = 0; i <= count; i++) {
      posts.setMatrixAt(i, new THREE.Matrix4().makeTranslation(width * (i / count - 0.5), 0, 0));
    }
    wall.add(posts);
    scene.add(wall);
    scene.userData.fences.push(wall);
  }
}

function addParkProps(scene) {
  const wood = new THREE.MeshLambertMaterial({ color: 0x8a5a32 });
  const metal = new THREE.MeshLambertMaterial({ color: 0x4d565c });

  for (const z of [-3.2, 3.2]) {
    const bench = new THREE.Group();
    const seat = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.08, 0.42), wood);
    seat.position.y = 0.42;
    const back = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.42, 0.08), wood);
    back.position.set(0, 0.66, -0.18);
    const legL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.42, 0.38), metal);
    legL.position.set(-0.68, 0.21, 0);
    const legR = legL.clone();
    legR.position.x = 0.68;
    bench.add(seat, back, legL, legR);
    bench.position.set(-COURT_W / 2 - 1.7, 0, z);
    bench.rotation.y = Math.PI / 2;
    bench.traverse((child) => {
      if (child.isMesh) {
        child.castShadow = true;
        child.receiveShadow = true;
      }
    });
    scene.add(bench);
  }

  for (const [x, z] of [
    [-6.4, -8.6],
    [6.4, 8.6],
  ]) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 5.2, 8), metal);
    pole.position.set(x, 2.6, z);
    pole.castShadow = true;
    const lamp = new THREE.Mesh(
      new THREE.BoxGeometry(0.5, 0.12, 0.28),
      new THREE.MeshLambertMaterial({ color: 0xf2f0e4, emissive: 0xfff1c2, emissiveIntensity: 0.25 })
    );
    lamp.position.set(x, 5.15, z);
    scene.add(pole, lamp);
  }
}

function createNameplate(text) {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext("2d");
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.SpriteMaterial({
    map: texture,
    transparent: true,
    depthTest: false,
  });
  const sprite = new THREE.Sprite(material);
  sprite.position.set(0, 2.18, 0);
  sprite.scale.set(1.12, 0.28, 1);
  sprite.renderOrder = 10;

  function setText(next) {
    const label = String(next || "").slice(0, 16);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = "rgba(7, 16, 24, 0.78)";
    roundRect(ctx, 28, 14, 200, 36, 14);
    ctx.fill();
    ctx.strokeStyle = "rgba(214, 232, 92, 0.7)";
    ctx.lineWidth = 2;
    roundRect(ctx, 28, 14, 200, 36, 14);
    ctx.stroke();
    ctx.fillStyle = "#eef4f7";
    ctx.font = "700 22px Segoe UI, Trebuchet MS, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(label, 128, 32, 180);
    texture.needsUpdate = true;
  }

  setText(text);
  return { sprite, setText };
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
