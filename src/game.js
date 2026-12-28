import * as THREE from "three";
import {
  addGrassTufts,
  addParkGround,
  addRealisticTrees,
  createCourtLife,
  createGrassTexture,
} from "./court-env.js";
import { mergeColored, mergeSimple, VERTEX_LAMBERT } from "./mesh-merge.js";
import { sfx } from "./audio.js";

const COURT_W = 6.1;
const COURT_L = 13.41;
const HALF_L = COURT_L / 2;
const KITCHEN = 2.13;
const NET_H = 0.88;
const BALL_R = 0.2;
const GRAVITY = -13.5;
const PLAYER_SPEED = 5.4;
const CPU_SPEED = 4.5;
const HIT_RANGE = 1.18;
const SMASH_RANGE = 1.32;
const WIN_SCORE = 11;
const JUMP_SPEED = 5.4;
const PLAYER_GRAVITY = -16;
const SMASH_COOLDOWN = 2.2;
const HIT_BUFFER = 0.28;
const SMASH_BUFFER = 0.36;
const SWING_TIME = 0.5;
const SMASH_TIME = 0.62;

const LOW_POWER =
  window.matchMedia("(max-width: 900px)").matches ||
  window.matchMedia("(pointer: coarse)").matches ||
  (navigator.hardwareConcurrency || 8) <= 4;

export function createGame({ canvas, controls, onScore, onStatus, onSkill, onView, onWin, onOpponent }) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: !LOW_POWER,
    powerPreference: "high-performance",
    alpha: false,
    stencil: false,
  });
  let pixelRatio = LOW_POWER ? 1 : Math.min(window.devicePixelRatio || 1, 1.5);
  renderer.setPixelRatio(pixelRatio);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = LOW_POWER ? THREE.NoToneMapping : THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.shadowMap.enabled = !LOW_POWER;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x8ec4de);
  if (!LOW_POWER) scene.fog = new THREE.Fog(0xb7d4e4, 34, 96);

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
    walkTime: 0,
    moving: false,
    moveX: 0,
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
    walkTime: 0,
    moving: false,
    moveX: 0,
  };

  const you = createHuman({
    jersey: 0x1f8f92,
    shorts: 0xf3f0e6,
    accent: 0xd6e85c,
    skin: 0xe0b089,
    hair: 0x2a2118,
    visor: true,
  });
  const rival = createHuman({
    jersey: 0xc4513a,
    shorts: 0x1d2a44,
    accent: 0xf0b429,
    skin: 0xc68642,
    hair: 0x1a120c,
    headband: true,
  });
  scene.add(you.group, rival.group);
  const youPlate = createNameplate("Player");
  const rivalPlate = createNameplate("CPU");
  you.group.add(youPlate.sprite);
  rival.group.add(rivalPlate.sprite);

  scene.add(new THREE.HemisphereLight(0xd7eeff, 0x4d6a3c, 0.72));
  scene.add(new THREE.AmbientLight(0xfff4df, 0.18));
  const sun = new THREE.DirectionalLight(0xffe2b0, 1.55);
  sun.position.set(14, 22, 9);
  sun.castShadow = !LOW_POWER;
  sun.shadow.mapSize.set(LOW_POWER ? 512 : 1024, LOW_POWER ? 512 : 1024);
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 60;
  sun.shadow.camera.left = -22;
  sun.shadow.camera.right = 22;
  sun.shadow.camera.top = 22;
  sun.shadow.camera.bottom = -22;
  sun.shadow.bias = -0.00025;
  scene.add(sun);

  const courtLife = buildCourt(scene);

  const ballMesh = new THREE.Mesh(
    new THREE.SphereGeometry(BALL_R, 18, 14),
    new THREE.MeshStandardMaterial({
      color: 0xf4ff6a,
      emissive: 0xc6d63a,
      emissiveIntensity: 0.55,
      roughness: 0.35,
    })
  );
  ballMesh.castShadow = true;
  scene.add(ballMesh);

  const ballMarker = new THREE.Mesh(
    new THREE.RingGeometry(0.22, 0.32, 24),
    new THREE.MeshBasicMaterial({
      color: 0xf4ff6a,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
    })
  );
  ballMarker.rotation.x = -Math.PI / 2;
  scene.add(ballMarker);

  const ball = { x: 0, y: 1, z: 4.6, vx: 0, vy: 0, vz: 0 };
  const smashTrail = [];
  for (let i = 0; i < 7; i += 1) {
    const ghost = new THREE.Mesh(
      new THREE.SphereGeometry(BALL_R * (1.25 - i * 0.09), 10, 8),
      new THREE.MeshBasicMaterial({
        color: 0xfff1a8,
        transparent: true,
        opacity: 0,
      })
    );
    ghost.visible = false;
    scene.add(ghost);
    smashTrail.push(ghost);
  }
  const smashBurst = new THREE.Mesh(
    new THREE.RingGeometry(0.18, 0.42, 20),
    new THREE.MeshBasicMaterial({
      color: 0xffe08a,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
    })
  );
  smashBurst.visible = false;
  scene.add(smashBurst);
  const clock = new THREE.Clock();
  let running = false;
  let matchOver = false;
  let raf = 0;
  let youScore = 0;
  let cpuScore = 0;
  let serving = "you";
  let phase = "serve";
  let lastHitter = null;
  let bounceSide = null;
  let bounceCount = 0;
  let rallyLive = false;
  let cpuSwingTimer = 0;
  let pointTimer = 0;
  let viewMode = "back";
  const viewOrder = ["back", "front", "side"];
  let swingBuffer = 0;
  let smashBuffer = 0;
  let lastPlayerSide = 1;
  let smashFx = 0;
  let camShake = 0;
  const trailPoints = [];
  let sceneMode = "lobby";
  let matchKind = "cpu";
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
    yaw: 0,
    pitch: 0,
  };
  let remoteSwingBuffer = 0;
  let remoteSmashBuffer = 0;
  let snapSendTimer = 0;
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
    const portrait = height > width;
    camera.aspect = width / height;
    camera.fov = portrait ? 70 : 55;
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

  function resetBallForServe() {
    rallyLive = false;
    lastHitter = null;
    bounceSide = null;
    bounceCount = 0;
    ball.vx = 0;
    ball.vy = 0;
    ball.vz = 0;
    if (serving === "you") {
      player.x = 0.8;
      player.z = 5.6;
      ball.x = player.x + 0.38;
      ball.y = 1.05;
      ball.z = player.z - 0.35;
      setStatus(controls.isTouch ? "Your serve · tap Hit" : "Your serve · right click to hit");
    } else {
      cpu.x = -0.8;
      cpu.z = -5.6;
      ball.x = cpu.x;
      ball.y = 1.05;
      ball.z = cpu.z + 0.55;
      cpuSwingTimer = 0.7;
      setStatus(matchKind === "online" ? `${opponentName} serve` : "CPU serve");
    }
    phase = "serve";
  }

  function shotAim(from, smash = false) {
    const speed = smash ? 12.4 : from === "you" ? 7.1 : 6.9;
    const targetZ = from === "you" ? -4.8 : 4.8;
    const flight = Math.max(0.55, Math.abs(targetZ - ball.z) / speed);
    let targetX;
    if (from === "you") {
      const contact = ball.x - player.x;
      let side = 0;
      if (Math.abs(player.moveX) > 0.2) {
        side = Math.sign(player.moveX);
        if (side > 0 && player.x > 2.15) side = -1;
        if (side < 0 && player.x < -2.15) side = 1;
      } else if (Math.abs(player.yaw) > 0.12) side = Math.sign(player.yaw);
      else if (phase === "rally" && Math.abs(contact) > 0.18) side = Math.sign(contact);
      else side = -lastPlayerSide;
      lastPlayerSide = side;
      const width = 1.75 + Math.min(0.55, Math.abs(player.moveX) * 0.45 + Math.abs(contact) * 0.35);
      targetX = side * width + player.yaw * 0.55;
    } else if (matchKind === "online") {
      const contact = ball.x - cpu.x;
      let side = 0;
      if (Math.abs(cpu.moveX) > 0.2) {
        side = Math.sign(cpu.moveX);
        if (side > 0 && cpu.x > 2.15) side = -1;
        if (side < 0 && cpu.x < -2.15) side = 1;
      } else if (Math.abs(cpu.yaw) > 0.12) side = Math.sign(-cpu.yaw);
      else if (phase === "rally" && Math.abs(contact) > 0.18) side = Math.sign(contact);
      else side = lastPlayerSide;
      const width = 1.75 + Math.min(0.55, Math.abs(cpu.moveX) * 0.45 + Math.abs(contact) * 0.35);
      targetX = side * width - cpu.yaw * 0.55;
    } else {
      targetX = (player.x >= 0 ? -1.7 : 1.7) + (Math.random() - 0.5) * 0.45;
    }
    targetX = THREE.MathUtils.clamp(targetX, -2.35, 2.35);
    return THREE.MathUtils.clamp((targetX - ball.x) / flight, -2.5, 2.5);
  }

  function startRally(from, dir, smash = false) {
    lastHitter = from;
    rallyLive = true;
    bounceSide = null;
    bounceCount = 0;
    ball.vx = shotAim(from, smash);
    phase = "rally";
    if (smash) {
      ball.vy = Math.max(3.9, 4.8 - ball.y);
      ball.vz = dir * 12.4;
      smashFx = 0.95;
      camShake = 0.32;
      ballMesh.material.emissive.setHex(0xfff4b0);
      ballMesh.material.emissiveIntensity = 1.55;
      ballMesh.material.color.setHex(0xfff7c2);
      ballMesh.scale.set(1.55, 0.9, 1.7);
      ballMarker.material.color.setHex(0xffc44d);
      smashBurst.visible = true;
      smashBurst.position.set(ball.x, ball.y, ball.z);
      smashBurst.lookAt(camera.position);
      smashBurst.scale.setScalar(0.7);
      smashBurst.material.opacity = 0.95;
      trailPoints.length = 0;
      setStatus("Smash!");
    } else {
      ball.vy = from === "you" ? 6.6 : 6.4;
      ball.vz = dir * (from === "you" ? 7.1 : 6.9);
      clearSmashFx();
      setStatus(from === "you" ? "Rally" : `${opponentName} hit`);
    }
  }

  function clearSmashFx() {
    smashFx = 0;
    ballMesh.scale.set(1, 1, 1);
    ballMesh.material.color.setHex(0xf4ff6a);
    ballMesh.material.emissive.setHex(0xc6d63a);
    ballMesh.material.emissiveIntensity = 0.55;
    ballMarker.material.color.setHex(0xf4ff6a);
    smashBurst.visible = false;
    smashBurst.material.opacity = 0;
    for (const ghost of smashTrail) {
      ghost.visible = false;
      ghost.material.opacity = 0;
    }
    trailPoints.length = 0;
  }

  function updateSmashFx(dt) {
    if (smashFx <= 0) return;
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
      ghost.material.opacity = 0.72 * (1 - i / smashTrail.length) * (smashFx / 0.95);
    });
    if (smashBurst.visible) {
      smashBurst.scale.addScalar(dt * 6.5);
      smashBurst.material.opacity = Math.max(0, smashBurst.material.opacity - dt * 2.4);
      smashBurst.lookAt(camera.position);
      if (smashBurst.material.opacity <= 0.02) smashBurst.visible = false;
    }
    const fade = smashFx / 0.95;
    ballMesh.scale.set(1 + 0.55 * fade, 1 - 0.1 * fade, 1 + 0.7 * fade);
    ballMesh.material.emissiveIntensity = 0.55 + fade;
    if (smashFx <= 0) clearSmashFx();
  }

  function awardPoint(winner, reason) {
    if (phase === "point" || matchOver) return;
    phase = "point";
    rallyLive = false;
    clearSmashFx();
    pointTimer = 1.15;
    if (winner === "you") youScore += 1;
    else cpuScore += 1;
    onScore(youScore, cpuScore);
    setStatus(`${winner === "you" ? "Your point" : `${opponentName} point`} · ${reason}`);
    serving = winner;
    courtLife.cheer();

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
    const dist = Math.hypot(ball.x - actor.x, ball.z - actor.z);
    const onSide = who === "you" ? ball.z > 0.05 : ball.z < -0.05;
    const range = smash ? SMASH_RANGE : HIT_RANGE;
    const reach = (smash ? 2.25 : 2.05) + (who === "you" ? player.y : cpu.y);
    return dist <= range && ball.y <= reach && ball.y >= 0.18 && onSide;
  }

  function tryHit(who, smash = false) {
    if (!canReach(who, smash)) return false;
    const actor = who === "you" ? player : cpu;
    actor.swing = smash ? SMASH_TIME : SWING_TIME;
    actor.smash = smash ? SMASH_TIME : 0;
    actor.facing = Math.atan2(ball.x - actor.x, ball.z - actor.z);
    if (smash && actor.y < 0.05) actor.vy = JUMP_SPEED * 0.78;
    startRally(who, who === "you" ? -1 : 1, smash);
    if (smash) sfx.smash();
    else sfx.hit();
    return true;
  }

  function incomingOnYourSide() {
    return phase === "rally" && ball.z > 0.12 && ball.vz > -1.2;
  }

  function smashAvailable() {
    return player.smashCooldown <= 0 && incomingOnYourSide() && canReach("you", true);
  }

  function updateJump(dt) {
    if (controls.consumeJump() && player.y <= 0.001) {
      player.vy = JUMP_SPEED;
      sfx.jump();
    }
    applyJumpPhysics(player, dt);
  }

  function applyJumpPhysics(actor, dt) {
    actor.vy = (actor.vy || 0) + PLAYER_GRAVITY * dt;
    actor.y = (actor.y || 0) + actor.vy * dt;
    if (actor.y <= 0) {
      actor.y = 0;
      actor.vy = 0;
    }
  }

  function updateSkillHud() {
    if (!onSkill) return;
    if (player.smashCooldown > 0) {
      onSkill(`Smash ${player.smashCooldown.toFixed(1)}s`);
    } else if (smashAvailable()) {
      onSkill(controls.isTouch ? "Smash now" : "Smash now · E");
    } else if (incomingOnYourSide() && player.smashCooldown <= 0) {
      onSkill(controls.isTouch ? "Ball coming · Smash" : "Ball coming · E smash");
    } else {
      onSkill("Smash ready");
    }
  }

  function updateBall(dt) {
    if (phase === "serve") {
      if (serving === "you") {
        ball.x = player.x + 0.38;
        ball.z = player.z - 0.35;
        ball.y = 1.05 + Math.sin(clock.elapsedTime * 4) * 0.04;
      } else {
        ball.x = cpu.x;
        ball.z = cpu.z + 0.55;
        ball.y = 1.05;
      }
      ballMesh.position.set(ball.x, ball.y, ball.z);
      ballMarker.position.set(ball.x, 0.03, ball.z);
      clearSmashFx();
      return;
    }

    if (!rallyLive) {
      ballMesh.position.set(ball.x, ball.y, ball.z);
      ballMarker.position.set(ball.x, 0.03, ball.z);
      return;
    }

    ball.vy += GRAVITY * dt;
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;
    ball.z += ball.vz * dt;

    if (Math.abs(ball.z) < 0.1 && ball.y - BALL_R < NET_H && ball.y > 0) {
      sfx.net();
      awardPoint(lastHitter === "you" ? "cpu" : "you", "net");
      ballMesh.position.set(ball.x, ball.y, ball.z);
      return;
    }

    if (ball.y <= BALL_R) {
      ball.y = BALL_R;
      if (!inCourt(ball.x, ball.z)) {
        awardPoint(lastHitter === "you" ? "cpu" : "you", "out");
      } else {
        const side = sideOf(ball.z);
        if (bounceSide === side) bounceCount += 1;
        else {
          bounceSide = side;
          bounceCount = 1;
        }
        if (bounceCount >= 2) {
          awardPoint(side === "you" ? "cpu" : "you", "double bounce");
        } else {
          ball.vy = Math.abs(ball.vy) * 0.68;
          ball.vx *= 0.92;
          ball.vz *= 0.92;
          sfx.bounce();
        }
      }
    }

    if (Math.abs(ball.z) > HALF_L + 1.6 || Math.abs(ball.x) > COURT_W) {
      if (rallyLive) awardPoint(lastHitter === "you" ? "cpu" : "you", "out");
    }

    ballMesh.position.set(ball.x, Math.max(ball.y, BALL_R), ball.z);
    ballMarker.position.set(ball.x, 0.03, ball.z);
    ballMesh.rotation.x += dt * (smashFx > 0 ? 18 : 8);
    updateSmashFx(dt);
  }

  function clampPlayer() {
    player.x = THREE.MathUtils.clamp(player.x, -COURT_W / 2 + 0.3, COURT_W / 2 - 0.3);
    player.z = THREE.MathUtils.clamp(player.z, 0.55, HALF_L - 0.35);
  }

  function updateCpu(dt) {
    cpu.swing = Math.max(0, cpu.swing - dt);
    cpu.smash = Math.max(0, cpu.smash - dt);
    cpu.moving = false;
    let targetX = cpu.x;
    let targetZ = -5.2;

    if (phase === "serve" && serving === "cpu") {
      cpuSwingTimer -= dt;
      if (cpuSwingTimer <= 0) tryHit("cpu");
    } else if (rallyLive && ball.z < 0.4) {
      targetX = ball.x + ball.vx * 0.18;
      targetZ = THREE.MathUtils.clamp(ball.z - 0.35, -HALF_L + 0.4, -0.7);
      const dist = Math.hypot(ball.x - cpu.x, ball.z - cpu.z);
      if (dist < HIT_RANGE && ball.vz < 1.5 && Math.random() > 0.012) {
        tryHit("cpu");
      }
    } else if (rallyLive) {
      targetX *= 0.9;
      targetZ = -4.8;
    }

    const dx = targetX - cpu.x;
    const dz = targetZ - cpu.z;
    const len = Math.hypot(dx, dz) || 1;
    const step = Math.min(CPU_SPEED * dt, len);
    cpu.x += (dx / len) * step;
    cpu.z += (dz / len) * step;
    cpu.moving = step > 0.01;
    if (cpu.moving) cpu.walkTime += dt;
    cpu.x = THREE.MathUtils.clamp(cpu.x, -COURT_W / 2 + 0.3, COURT_W / 2 - 0.3);
    cpu.z = THREE.MathUtils.clamp(cpu.z, -HALF_L + 0.35, -0.55);
    if (len > 0.05) cpu.facing = Math.atan2(dx, dz);
  }

  function syncActors(dt) {
    player.swing = Math.max(0, player.swing - dt);
    player.smash = Math.max(0, player.smash - dt);
    you.group.position.set(player.x, player.y, player.z);
    you.group.rotation.y = player.facing;
    rival.group.position.set(cpu.x, cpu.y || 0, cpu.z);
    rival.group.rotation.y = cpu.facing;
    rival.group.visible = sceneMode !== "lobby";
    ballMesh.visible = sceneMode !== "lobby";
    ballMarker.visible = sceneMode !== "lobby";
    const { width, height } = viewSize();
    const hideLobbyPlate = sceneMode === "lobby" && (width < 700 || height > width);
    youPlate.sprite.visible = !hideLobbyPlate;
    rivalPlate.sprite.visible = sceneMode !== "lobby";
    poseAthlete(you, player, dt);
    poseAthlete(rival, cpu, dt);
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

  function cycleView() {
    const next = viewOrder[(viewOrder.indexOf(viewMode) + 1) % viewOrder.length];
    setView(next);
  }

  function syncCamera() {
    if (sceneMode === "lobby") {
      const sway = Math.sin(clock.elapsedTime * 0.35) * 0.18;
      const { width, height } = viewSize();
      if (height > width) {
        camera.position.set(0.28 + sway * 0.35, 1.74, 5.9);
        camera.lookAt(0.02, 1.16, 2.15);
      } else {
        camera.position.set(1.55 + sway, 1.58, 4.35);
        camera.lookAt(0.05, 1.22, 2.15);
      }
      return;
    }
    const lookY = 1.15 + player.y * 0.45;
    if (viewMode === "front") {
      camera.position.set(
        player.x * 0.25 + Math.sin(player.yaw) * 0.8,
        THREE.MathUtils.clamp(4.6 - player.pitch * 1.4, 3.4, 6.2),
        -HALF_L - 3.4
      );
      camera.lookAt(player.x, lookY, player.z - 0.4);
      if (camShake > 0) {
        camera.position.x += (Math.random() - 0.5) * camShake;
        camera.position.y += (Math.random() - 0.5) * camShake * 0.55;
      }
      return;
    }
    if (viewMode === "side") {
      camera.position.set(
        COURT_W / 2 + 12.6,
        THREE.MathUtils.clamp(6.4 - player.pitch * 1.2, 5.4, 7.6),
        player.z * 0.25 + player.yaw
      );
      camera.lookAt(0, 1.15, player.z * 0.15);
      if (camShake > 0) {
        camera.position.x += (Math.random() - 0.5) * camShake;
        camera.position.y += (Math.random() - 0.5) * camShake * 0.55;
      }
      return;
    }

    const height = THREE.MathUtils.clamp(5.6 - player.pitch * 1.8, 4.2, 7.2);
    camera.position.set(
      player.x * 0.35 + Math.sin(player.yaw) * 1.2,
      height,
      player.z + 6.4
    );
    camera.lookAt(player.x * 0.25, lookY, player.z - 3.4);
    if (camShake > 0) {
      camera.position.x += (Math.random() - 0.5) * camShake;
      camera.position.y += (Math.random() - 0.5) * camShake * 0.55;
    }
  }

  function localActor() {
    return netRole === "guest" ? cpu : player;
  }

  function applyLocalMove(actor, input, dt, nearSide) {
    actor.moveX = input.x;
    actor.moving = Boolean(input.x || input.z);
    if (actor.moving) {
      actor.x += input.x * PLAYER_SPEED * dt;
      actor.z += input.z * PLAYER_SPEED * dt;
      actor.facing = Math.atan2(input.x, input.z);
      actor.walkTime += dt;
    } else if (nearSide ? incomingOnYourSide() : phase === "rally" && ball.z < -0.12) {
      actor.facing = Math.atan2(ball.x - actor.x, ball.z - actor.z);
    } else {
      actor.facing = nearSide ? Math.PI : 0;
    }
  }

  function clampRival() {
    cpu.x = THREE.MathUtils.clamp(cpu.x, -COURT_W / 2 + 0.3, COURT_W / 2 - 0.3);
    cpu.z = THREE.MathUtils.clamp(cpu.z, -HALF_L + 0.35, -0.55);
  }

  function handleHitInput(who, swingBuf, smashBuf, smashCooldown, isTouch) {
    let nextSwing = swingBuf;
    let nextSmash = smashBuf;
    let nextCooldown = smashCooldown;
    if (nextSwing > 0) {
      if (phase === "serve" && serving === who) {
        if (tryHit(who)) nextSwing = 0;
        else if (who === "you") {
          setStatus(isTouch ? "Move closer, then tap Hit" : "Move closer, then hit");
        }
      } else if (phase === "rally" && tryHit(who)) {
        nextSwing = 0;
      }
    }
    if (nextSmash > 0) {
      if (nextCooldown > 0) {
        if (who === "you") setStatus("Smash cooling down");
        nextSmash = 0;
      } else if (phase === "serve" && serving === who) {
        if (who === "you") {
          setStatus(isTouch ? "Serve first, then tap Smash" : "Serve first, then smash in a rally");
        }
        nextSmash = 0;
      } else if (phase === "rally" && tryHit(who, true)) {
        nextCooldown = SMASH_COOLDOWN;
        nextSmash = 0;
      }
    }
    return { swing: nextSwing, smash: nextSmash, cooldown: nextCooldown };
  }

  function captureLocalActions() {
    const look = controls.consumeLook();
    const move = controls.getMove();
    const swing = controls.consumeSwing();
    const jump = controls.consumeJump();
    const smash = controls.consumeSmash();
    const view = controls.consumeViewCycle();
    return { look, move, swing, jump, smash, view };
  }

  function applyYouControl(actions, dt) {
    player.yaw = THREE.MathUtils.clamp(player.yaw + actions.look.yaw, -0.7, 0.7);
    player.pitch = THREE.MathUtils.clamp(player.pitch + actions.look.pitch, -0.4, 0.45);
    applyLocalMove(player, actions.move, dt, true);
    clampPlayer();
    if (actions.jump && player.y <= 0.001) {
      player.vy = JUMP_SPEED;
      sfx.jump();
    }
    applyJumpPhysics(player, dt);
    player.smashCooldown = Math.max(0, player.smashCooldown - dt);
    if (actions.view) cycleView();

    if (actions.swing) {
      swingBuffer = HIT_BUFFER;
      if (phase === "rally" && !canReach("you")) {
        setStatus(controls.isTouch ? "Too far · move closer, then Hit" : "Too far · move closer, then hit");
      }
    }
    if (actions.smash) {
      smashBuffer = SMASH_BUFFER;
      if (phase === "rally" && player.smashCooldown <= 0 && !canReach("you", true)) {
        setStatus("Too far · get next to the ball to smash");
      }
    }
    swingBuffer = Math.max(0, swingBuffer - dt);
    smashBuffer = Math.max(0, smashBuffer - dt);
    const hit = handleHitInput("you", swingBuffer, smashBuffer, player.smashCooldown, controls.isTouch);
    swingBuffer = hit.swing;
    smashBuffer = hit.smash;
    player.smashCooldown = hit.cooldown;
    updateSkillHud();
  }

  function updateRemote(dt) {
    cpu.swing = Math.max(0, cpu.swing - dt);
    cpu.smash = Math.max(0, cpu.smash - dt);
    cpu.yaw = THREE.MathUtils.clamp(cpu.yaw + remoteInput.yaw, -0.7, 0.7);
    cpu.pitch = THREE.MathUtils.clamp(cpu.pitch + remoteInput.pitch, -0.4, 0.45);
    remoteInput.yaw = 0;
    remoteInput.pitch = 0;
    const move = { x: -remoteInput.x, z: -remoteInput.z };
    applyLocalMove(cpu, move, dt, false);
    clampRival();
    if (remoteInput.jump && cpu.y <= 0.001) cpu.vy = JUMP_SPEED;
    remoteInput.jump = false;
    applyJumpPhysics(cpu, dt);
    cpu.smashCooldown = Math.max(0, cpu.smashCooldown - dt);

    if (remoteInput.swing) {
      remoteSwingBuffer = HIT_BUFFER;
      remoteInput.swing = false;
    }
    if (remoteInput.smash) {
      remoteSmashBuffer = SMASH_BUFFER;
      remoteInput.smash = false;
    }
    remoteSwingBuffer = Math.max(0, remoteSwingBuffer - dt);
    remoteSmashBuffer = Math.max(0, remoteSmashBuffer - dt);
    const hit = handleHitInput("cpu", remoteSwingBuffer, remoteSmashBuffer, cpu.smashCooldown, false);
    remoteSwingBuffer = hit.swing;
    remoteSmashBuffer = hit.smash;
    cpu.smashCooldown = hit.cooldown;
  }

  function packActor(actor) {
    return {
      x: actor.x,
      y: actor.y || 0,
      z: actor.z,
      vy: actor.vy || 0,
      yaw: actor.yaw || 0,
      facing: actor.facing,
      swing: actor.swing,
      smash: actor.smash,
      smashCooldown: actor.smashCooldown || 0,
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
      matchOver,
      status: statusText,
      ball: { ...ball },
      player: packActor(player),
      cpu: packActor(cpu),
    });
  }

  let lastGuestVy = 0;
  let lastGuestYouSwing = 0;
  let lastGuestCpuSwing = 0;
  let lastGuestYouScore = 0;
  let lastGuestCpuScore = 0;
  let lastGuestPhase = "serve";

  function applySnapshot(data) {
    snapshot = data;
    lastSnapAt = performance.now();
    const nextYou = data.cpuScore;
    const nextCpu = data.youScore;
    youScore = nextYou;
    cpuScore = nextCpu;
    phase = data.phase;
    serving = data.serving === "you" ? "cpu" : "you";
    matchOver = data.matchOver;
    Object.assign(ball, data.ball);
    ball.x *= -1;
    ball.z *= -1;
    ball.vx *= -1;
    ball.vz *= -1;
    Object.assign(player, data.cpu);
    player.x *= -1;
    player.z *= -1;
    player.facing += Math.PI;
    Object.assign(cpu, data.player);
    cpu.x *= -1;
    cpu.z *= -1;
    cpu.facing += Math.PI;
    if (player.swing > 0.2 && lastGuestYouSwing <= 0.2) {
      if (player.smash > 0.2) sfx.smash();
      else sfx.hit();
    }
    if (cpu.swing > 0.2 && lastGuestCpuSwing <= 0.2) {
      if (cpu.smash > 0.2) sfx.smash();
      else sfx.hit();
    }
    if (lastGuestVy < -0.4 && ball.vy > 0.2 && ball.y < 0.45) sfx.bounce();
    if (phase === "point" && lastGuestPhase !== "point") {
      sfx.point(youScore > lastGuestYouScore);
      sfx.cheer();
    }
    if (matchOver && running) {
      if (youScore >= cpuScore) sfx.win();
      else sfx.lose();
    }
    lastGuestVy = ball.vy;
    lastGuestYouSwing = player.swing || 0;
    lastGuestCpuSwing = cpu.swing || 0;
    lastGuestYouScore = youScore;
    lastGuestCpuScore = cpuScore;
    lastGuestPhase = phase;
    onScore(youScore, cpuScore);
    if (phase === "serve") {
      setStatus(
        serving === "you"
          ? controls.isTouch
            ? "Your serve · tap Hit"
            : "Your serve · right click to hit"
          : `${opponentName} serve`
      );
    } else if (data.status) {
      setStatus(String(data.status).replaceAll("CPU", opponentName));
    }
    if (matchOver && running) {
      running = false;
      controls.releaseLook();
      onWin(youScore >= cpuScore, youScore, cpuScore);
    }
  }

  function handleNetMessage(msg) {
    if (!msg || typeof msg !== "object") return;
    if (msg.t === "in" && netRole === "host") {
      remoteInput.x = msg.x || 0;
      remoteInput.z = msg.z || 0;
      remoteInput.yaw += msg.yaw || 0;
      remoteInput.pitch += msg.pitch || 0;
      if (msg.swing) remoteInput.swing = true;
      if (msg.jump) remoteInput.jump = true;
      if (msg.smash) remoteInput.smash = true;
      return;
    }
    if (msg.t === "state" && netRole === "guest") {
      applySnapshot(msg);
      return;
    }
    if (msg.t === "bye") {
      fallbackToCpu("Opponent left · playing CPU");
    }
  }

  function fallbackToCpu(reason) {
    if (disconnectHandled || matchKind !== "online") return;
    disconnectHandled = true;
    matchKind = "cpu";
    netRole = null;
    opponentName = "CPU";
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

  function enterLobby() {
    sceneMode = "lobby";
    matchKind = "cpu";
    netRole = null;
    running = false;
    matchOver = false;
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
    player.moving = false;
    player.swing = 0;
    player.smash = 0;
    rival.group.visible = false;
    ballMesh.visible = false;
    ballMarker.visible = false;
    controls.releaseLook();
    syncCamera();
  }

  let fpsFrames = 0;
  let fpsTime = 0;
  let hidden = document.hidden;

  document.addEventListener("visibilitychange", () => {
    hidden = document.hidden;
    if (!hidden) clock.getDelta();
  });

  function tick() {
    raf = requestAnimationFrame(tick);
    if (hidden) return;
    const dt = Math.min(clock.getDelta(), 0.05);
    fpsFrames += 1;
    fpsTime += dt;
    if (fpsTime >= 1.2) {
      const fps = fpsFrames / fpsTime;
      fpsFrames = 0;
      fpsTime = 0;
      if (fps < 42 && pixelRatio > 1) {
        pixelRatio = 1;
        resize();
      }
    }

    if (sceneMode === "lobby") {
      player.moving = false;
      player.facing = 0.35;
    } else if (running && !matchOver) {
      if (netRole === "guest") {
        const actions = captureLocalActions();
        if (actions.view) cycleView();
        if (net) {
          net.send({
            t: "in",
            x: actions.move.x,
            z: actions.move.z,
            yaw: actions.look.yaw,
            pitch: actions.look.pitch,
            swing: actions.swing,
            jump: actions.jump,
            smash: actions.smash,
          });
        }
        updateSkillHud();
        if (performance.now() - lastSnapAt > 8000) {
          fallbackToCpu("Connection lost · playing CPU");
        }
      } else {
        const actions = captureLocalActions();
        applyYouControl(actions, dt);
        if (matchKind === "online" && netRole === "host") updateRemote(dt);
        else updateCpu(dt);
        updateBall(dt);
        if (phase === "point" && !matchOver) {
          pointTimer -= dt;
          if (pointTimer <= 0) resetBallForServe();
        }
        if (matchKind === "online" && netRole === "host") {
          snapSendTimer -= dt;
          if (snapSendTimer <= 0) {
            snapSendTimer = 1 / 24;
            sendSnapshot();
          }
        }
      }
    } else if (netRole === "guest" && snapshot) {
      applyJumpPhysics(player, dt);
    }

    camShake = Math.max(0, camShake - dt);
    syncActors(dt);
    courtLife.update(dt, clock.elapsedTime, camera);
    syncCamera();
    renderer.render(scene, camera);
  }

  function resetMatch() {
    youScore = 0;
    cpuScore = 0;
    serving = "you";
    matchOver = false;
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
    lastPlayerSide = 1;
    swingBuffer = 0;
    smashBuffer = 0;
    remoteSwingBuffer = 0;
    remoteSmashBuffer = 0;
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
    onScore(0, 0);
    resetBallForServe();
    syncCamera();
  }

  window.addEventListener("resize", resize);
  resize();
  enterLobby();
  refreshNameplates();
  tick();

  const api = {
    enterLobby,
    setNames(you, rival) {
      playerName = you || "You";
      opponentName = rival || "CPU";
      refreshNameplates();
    },
    start(options = {}) {
      sceneMode = "match";
      matchKind = options.mode === "online" ? "online" : "cpu";
      netRole = options.role || null;
      net = options.net || null;
      opponentName = options.opponentName || (matchKind === "online" ? "Rival" : "CPU");
      playerName = options.playerName || playerName;
      refreshNameplates();
      disconnectHandled = false;
      lastSnapAt = performance.now();
      if (net) net.onMessage(handleNetMessage);
      if (net) {
        net.onClose(() => fallbackToCpu("Connection lost · playing CPU"));
      }
      resetMatch();
      if (netRole === "guest") {
        serving = "cpu";
        resetBallForServe();
      }
      running = true;
      clock.getDelta();
      sfx.unlock();
      sfx.start();
      controls.requestLook();
      setStatus(
        serving === "you"
          ? controls.isTouch
            ? "Your serve · tap Hit"
            : "Your serve · right click to hit"
          : `${opponentName} serve`
      );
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
        serving,
        ball: { ...ball },
        player: { x: player.x, y: player.y, z: player.z, smashCooldown: player.smashCooldown },
        cpu: { x: cpu.x, z: cpu.z },
        camera: { x: camera.position.x, y: camera.position.y, z: camera.position.z },
        viewMode,
        running,
        matchOver,
        pixelRatio,
        calls: renderer.info.render.calls,
        triangles: renderer.info.render.triangles,
      };
    },
    setView,
    cycleView,
    debugSwing() {
      controls.queueSwing();
    },
    debugJump() {
      controls.queueJump();
    },
    debugSmash() {
      controls.queueSmash();
    },
    dispose() {
      running = false;
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
      renderer.dispose();
    },
  };

  window.__pickleCourt = api;
  return api;
}

function buildCourt(scene) {
  scene.add(createSky());
  scene.add(createClouds());

  const grassMat = new THREE.MeshLambertMaterial({
    map: createGrassTexture(),
  });
  const grass = new THREE.Mesh(new THREE.PlaneGeometry(180, 180), grassMat);
  grass.rotation.x = -Math.PI / 2;
  grass.receiveShadow = true;
  scene.add(grass);

  addParkGround(scene, COURT_W, COURT_L);
  if (!LOW_POWER) addGrassTufts(scene, COURT_W, HALF_L);

  const court = new THREE.Mesh(
    new THREE.PlaneGeometry(COURT_W, COURT_L),
    new THREE.MeshLambertMaterial({
      map: createCourtTexture(),
    })
  );
  court.rotation.x = -Math.PI / 2;
  court.position.y = 0.012;
  court.receiveShadow = true;
  scene.add(court);

  const kitchenMat = new THREE.MeshLambertMaterial({
    color: 0x3b86a8,
    transparent: true,
    opacity: 0.55,
  });
  for (const sign of [-1, 1]) {
    const kitchen = new THREE.Mesh(new THREE.PlaneGeometry(COURT_W, KITCHEN), kitchenMat);
    kitchen.rotation.x = -Math.PI / 2;
    kitchen.position.set(0, 0.016, sign * (KITCHEN / 2));
    scene.add(kitchen);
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
  addRealisticTrees(scene);
  return createCourtLife(scene, { createHuman, courtW: COURT_W, halfL: HALF_L });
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

function createCourtTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#2b6f96";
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
  const net = new THREE.Mesh(
    new THREE.PlaneGeometry(COURT_W + 0.2, NET_H - 0.06),
    new THREE.MeshBasicMaterial({
      color: 0x1c2428,
      transparent: true,
      opacity: 0.42,
      side: THREE.DoubleSide,
    })
  );
  net.position.set(0, (NET_H - 0.06) / 2, 0);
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
    post.castShadow = !LOW_POWER;
    scene.add(post);
  }
}

function addFence(scene) {
  const postMat = new THREE.MeshLambertMaterial({ color: 0x6d767c });
  const meshMat = new THREE.MeshBasicMaterial({
    color: 0x9aa3a8,
    transparent: true,
    opacity: 0.22,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const halfW = COURT_W / 2 + 2.3;
  const halfL = HALF_L + 2.3;
  const height = 2.4;

  const walls = [
    { x: 0, z: -halfL, w: halfW * 2, d: 0.04 },
    { x: 0, z: halfL, w: halfW * 2, d: 0.04 },
    { x: -halfW, z: 0, w: 0.04, d: halfL * 2 },
    { x: halfW, z: 0, w: 0.04, d: halfL * 2 },
  ];
  for (const wall of walls) {
    const panel = new THREE.Mesh(new THREE.BoxGeometry(wall.w, height, wall.d), meshMat);
    panel.position.set(wall.x, height / 2, wall.z);
    scene.add(panel);
  }

  const spots = [];
  for (let x = -halfW; x <= halfW + 0.01; x += 2.3) {
    spots.push([x, -halfL], [x, halfL]);
  }
  for (let z = -halfL + 2.3; z <= halfL - 2.3 + 0.01; z += 2.3) {
    spots.push([-halfW, z], [halfW, z]);
  }
  const posts = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.04, 0.045, height, 6),
    postMat,
    spots.length
  );
  const dummy = new THREE.Object3D();
  spots.forEach(([x, z], i) => {
    dummy.position.set(x, height / 2, z);
    dummy.updateMatrix();
    posts.setMatrixAt(i, dummy.matrix);
  });
  posts.instanceMatrix.needsUpdate = true;
  scene.add(posts);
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

const HUMAN_MATS = new Map();
const HUMAN_GEOS = new Map();

function humanMat(key, factory) {
  if (!HUMAN_MATS.has(key)) HUMAN_MATS.set(key, factory());
  return HUMAN_MATS.get(key);
}

function humanGeo(key, factory) {
  if (!HUMAN_GEOS.has(key)) HUMAN_GEOS.set(key, factory());
  return HUMAN_GEOS.get(key);
}

function createHuman(outfit) {
  if (outfit.lite) return createLiteHuman(outfit);
  const lite = false;
  const group = new THREE.Group();
  const skin = new THREE.MeshLambertMaterial({ color: outfit.skin });
  const jersey = new THREE.MeshLambertMaterial({ color: outfit.jersey });
  const shorts = new THREE.MeshLambertMaterial({ color: outfit.shorts });
  const accent = new THREE.MeshLambertMaterial({ color: outfit.accent });
  const socks = new THREE.MeshLambertMaterial({ color: 0xf4f1ea });
  const shoes = new THREE.MeshLambertMaterial({ color: 0xf7f7f4 });
  const sole = new THREE.MeshLambertMaterial({ color: 0x2a2e33 });
  const hair = new THREE.MeshLambertMaterial({ color: outfit.hair });
  const eyeWhite = new THREE.MeshLambertMaterial({ color: 0xf7f4ee });
  const eyeDark = new THREE.MeshLambertMaterial({ color: 0x1b1f24 });
  const paddleMat = new THREE.MeshLambertMaterial({ color: 0xd6e85c });

  const pelvis = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8), shorts);
  pelvis.scale.set(1.15, 0.7, 0.85);
  pelvis.position.y = 0.94;
  group.add(pelvis);

  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 0.38, 4, 8), jersey);
  torso.position.y = 1.32;
  group.add(torso);

  if (!lite) {
    const chestStripe = new THREE.Mesh(new THREE.TorusGeometry(0.205, 0.018, 8, 18), accent);
    chestStripe.rotation.x = Math.PI / 2;
    chestStripe.position.y = 1.38;
    group.add(chestStripe);
  }

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 0.12, 8), skin);
  neck.position.y = 1.64;
  group.add(neck);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.19, 12, 10), skin);
  head.position.y = 1.86;
  group.add(head);

  const hairCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.195, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.58),
    hair
  );
  hairCap.position.y = 1.9;
  group.add(hairCap);

  addFace(group, skin, eyeWhite, eyeDark, lite);

  if (outfit.visor) {
    const visor = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.21, 0.05, 16, 1, false, 0, Math.PI), accent);
    visor.rotation.x = Math.PI / 2;
    visor.position.set(0, 1.9, 0.08);
    group.add(visor);
  }
  if (outfit.headband) {
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.185, 0.025, 8, 18), accent);
    band.rotation.x = Math.PI / 2;
    band.position.y = 1.9;
    group.add(band);
  }

  const leftArm = createArm(jersey, skin, accent, false);
  leftArm.shoulder.position.set(-0.3, 1.5, 0);
  group.add(leftArm.shoulder);

  const rightArm = createArm(jersey, skin, accent, true);
  rightArm.shoulder.position.set(0.3, 1.5, 0);
  group.add(rightArm.shoulder);

  if (outfit.paddle !== false) {
    const paddle = new THREE.Group();
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.16, 8), sole);
    const face = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.03, 16), paddleMat);
    face.rotation.x = Math.PI / 2;
    face.scale.set(1, 1, 1.25);
    face.position.y = -0.2;
    paddle.add(handle, face);
    paddle.position.set(0, -0.34, 0.05);
    rightArm.elbow.add(paddle);
  }

  const leftLeg = createLeg(shorts, skin, socks, shoes, sole);
  leftLeg.position.set(-0.12, 0.9, 0);
  group.add(leftLeg);
  const rightLeg = createLeg(shorts, skin, socks, shoes, sole);
  rightLeg.position.set(0.12, 0.9, 0);
  group.add(rightLeg);

  group.traverse((child) => {
    if (child.isMesh) {
      child.castShadow = !lite;
      child.receiveShadow = !lite;
    }
  });

  return {
    group,
    leftArm: leftArm.shoulder,
    rightArm: rightArm.shoulder,
    leftElbow: leftArm.elbow,
    rightElbow: rightArm.elbow,
    leftLeg,
    rightLeg,
    leftKnee: leftLeg.knee,
    rightKnee: rightLeg.knee,
    pose: {
      leftLegX: 0,
      rightLegX: 0,
      leftArmX: -0.42,
      rightArmX: -0.78,
      rightArmY: 0.22,
      rightArmZ: 0.38,
      leftElbowX: -0.55,
      rightElbowX: -0.95,
      bodyX: 0.04,
      bob: 0,
    },
  };
}

function createLiteHuman(outfit) {
  const group = new THREE.Group();
  const body = new THREE.Mesh(
    mergeColored([
      { geometry: humanGeo("lite-pelvis", () => new THREE.SphereGeometry(0.2, 7, 5)), color: outfit.shorts, y: 0.94, sx: 1.15, sy: 0.7, sz: 0.85 },
      { geometry: humanGeo("lite-torso", () => new THREE.CapsuleGeometry(0.2, 0.38, 2, 6)), color: outfit.jersey, y: 1.32 },
      { geometry: humanGeo("lite-neck", () => new THREE.CylinderGeometry(0.07, 0.08, 0.12, 6)), color: outfit.skin, y: 1.64 },
      { geometry: humanGeo("lite-head", () => new THREE.SphereGeometry(0.19, 8, 6)), color: outfit.skin, y: 1.86 },
      {
        geometry: humanGeo("lite-hair", () => new THREE.SphereGeometry(0.195, 7, 5, 0, Math.PI * 2, 0, Math.PI * 0.58)),
        color: outfit.hair,
        y: 1.9,
      },
      { geometry: humanGeo("lite-eye", () => new THREE.SphereGeometry(0.028, 5, 4)), color: 0xf7f4ee, x: -0.06, y: 1.88, z: 0.16 },
      { geometry: humanGeo("lite-eye", () => new THREE.SphereGeometry(0.028, 5, 4)), color: 0xf7f4ee, x: 0.06, y: 1.88, z: 0.16 },
      { geometry: humanGeo("lite-pupil", () => new THREE.SphereGeometry(0.014, 5, 4)), color: 0x1b1f24, x: -0.06, y: 1.88, z: 0.185 },
      { geometry: humanGeo("lite-pupil", () => new THREE.SphereGeometry(0.014, 5, 4)), color: 0x1b1f24, x: 0.06, y: 1.88, z: 0.185 },
      ...(outfit.visor
        ? [{ geometry: humanGeo("lite-visor", () => new THREE.CylinderGeometry(0.2, 0.21, 0.05, 10, 1, false, 0, Math.PI)), color: outfit.accent, y: 1.9, z: 0.08, rx: Math.PI / 2 }]
        : []),
      ...(outfit.headband
        ? [{ geometry: humanGeo("lite-band", () => new THREE.TorusGeometry(0.185, 0.025, 6, 10)), color: outfit.accent, y: 1.9, rx: Math.PI / 2 }]
        : []),
    ]),
    VERTEX_LAMBERT
  );
  group.add(body);

  const leftArm = createLiteArm(outfit, false);
  leftArm.shoulder.position.set(-0.3, 1.5, 0);
  group.add(leftArm.shoulder);
  const rightArm = createLiteArm(outfit, true);
  rightArm.shoulder.position.set(0.3, 1.5, 0);
  group.add(rightArm.shoulder);

  const leftLeg = createLiteLeg(outfit);
  leftLeg.position.set(-0.12, 0.9, 0);
  group.add(leftLeg);
  const rightLeg = createLiteLeg(outfit);
  rightLeg.position.set(0.12, 0.9, 0);
  group.add(rightLeg);

  group.traverse((child) => {
    if (child.isMesh) {
      child.castShadow = false;
      child.receiveShadow = false;
    }
  });

  return {
    group,
    leftArm: leftArm.shoulder,
    rightArm: rightArm.shoulder,
    leftElbow: leftArm.elbow,
    rightElbow: rightArm.elbow,
    leftLeg,
    rightLeg,
    leftKnee: leftLeg.knee,
    rightKnee: rightLeg.knee,
    pose: {
      leftLegX: 0,
      rightLegX: 0,
      leftArmX: -0.42,
      rightArmX: -0.78,
      rightArmY: 0.22,
      rightArmZ: 0.38,
      leftElbowX: -0.55,
      rightElbowX: -0.95,
      bodyX: 0.04,
      bob: 0,
    },
  };
}

function createLiteArm(outfit, withBand) {
  const shoulder = new THREE.Group();
  const parts = [
    { geometry: humanGeo("lite-sleeve", () => new THREE.CapsuleGeometry(0.075, 0.12, 2, 6)), color: outfit.jersey, y: -0.12 },
    { geometry: humanGeo("lite-forearm", () => new THREE.CapsuleGeometry(0.055, 0.16, 2, 6)), color: outfit.skin, y: -0.4 },
    { geometry: humanGeo("lite-hand", () => new THREE.SphereGeometry(0.055, 6, 5)), color: outfit.skin, y: -0.58 },
  ];
  if (withBand) {
    parts.push({
      geometry: humanGeo("lite-wrist", () => new THREE.TorusGeometry(0.058, 0.012, 5, 8)),
      color: outfit.accent,
      y: -0.5,
      rx: Math.PI / 2,
    });
  }
  shoulder.add(new THREE.Mesh(mergeColored(parts), VERTEX_LAMBERT));
  const elbow = new THREE.Group();
  elbow.position.y = -0.26;
  shoulder.add(elbow);
  return { shoulder, elbow };
}

function createLiteLeg(outfit) {
  const pivot = new THREE.Group();
  pivot.add(
    new THREE.Mesh(
      mergeColored([
        { geometry: humanGeo("lite-thigh", () => new THREE.CapsuleGeometry(0.085, 0.16, 2, 6)), color: outfit.shorts, y: -0.16 },
      ]),
      VERTEX_LAMBERT
    )
  );
  const knee = new THREE.Group();
  knee.position.y = -0.34;
  knee.add(
    new THREE.Mesh(
      mergeColored([
        { geometry: humanGeo("lite-calf", () => new THREE.CapsuleGeometry(0.06, 0.18, 2, 6)), color: outfit.skin, y: -0.08 },
        { geometry: humanGeo("lite-sock", () => new THREE.CylinderGeometry(0.062, 0.058, 0.16, 6)), color: 0xf4f1ea, y: -0.24 },
        { geometry: humanGeo("lite-shoe", () => new THREE.SphereGeometry(0.08, 6, 5)), color: 0xf7f7f4, y: -0.36, z: 0.05, sx: 0.9, sy: 0.55, sz: 1.45 },
        { geometry: humanGeo("lite-sole", () => new THREE.BoxGeometry(0.13, 0.03, 0.24)), color: 0x2a2e33, y: -0.41, z: 0.05 },
      ]),
      VERTEX_LAMBERT
    )
  );
  pivot.add(knee);
  pivot.knee = knee;
  return pivot;
}

function addFace(group, skin, eyeWhite, eyeDark, lite = false) {
  const eyeSeg = lite ? 6 : 10;
  for (const x of [-0.06, 0.06]) {
    const white = new THREE.Mesh(
      lite ? humanGeo("eyeWhite", () => new THREE.SphereGeometry(0.032, 6, 5)) : new THREE.SphereGeometry(0.032, 10, 8),
      eyeWhite
    );
    white.position.set(x, 1.88, 0.16);
    const pupil = new THREE.Mesh(
      lite ? humanGeo("eyeDark", () => new THREE.SphereGeometry(0.016, 6, 5)) : new THREE.SphereGeometry(0.016, 8, 8),
      eyeDark
    );
    pupil.position.set(x, 1.88, 0.185);
    group.add(white, pupil);
  }
  if (lite) return;
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.028, eyeSeg, 8), skin);
  nose.position.set(0, 1.84, 0.18);
  group.add(nose);
  for (const x of [-0.18, 0.18]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 8), skin);
    ear.scale.set(0.55, 1, 0.7);
    ear.position.set(x, 1.86, 0.01);
    group.add(ear);
  }
}

function createArm(jersey, skin, accent, withBand) {
  const shoulder = new THREE.Group();
  const sleeve = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.12, 3, 6), jersey);
  sleeve.position.y = -0.12;
  const elbow = new THREE.Group();
  elbow.position.y = -0.26;
  const forearm = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.16, 3, 6), skin);
  forearm.position.y = -0.14;
  const hand = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), skin);
  hand.position.y = -0.32;
  elbow.add(forearm, hand);
  shoulder.add(sleeve, elbow);
  if (withBand) {
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.058, 0.012, 6, 12), accent);
    band.rotation.x = Math.PI / 2;
    band.position.y = -0.24;
    elbow.add(band);
  }
  return { shoulder, elbow };
}

function createLeg(shorts, skin, socks, shoes, sole) {
  const pivot = new THREE.Group();
  const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.16, 3, 6), shorts);
  thigh.position.y = -0.16;
  const knee = new THREE.Group();
  knee.position.y = -0.34;
  const calf = new THREE.Mesh(new THREE.CapsuleGeometry(0.06, 0.18, 3, 6), skin);
  calf.position.y = -0.08;
  const sock = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.058, 0.16, 10), socks);
  sock.position.y = -0.24;
  const shoe = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), shoes);
  shoe.scale.set(0.9, 0.55, 1.45);
  shoe.position.set(0, -0.36, 0.05);
  const shoeSole = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.03, 0.24), sole);
  shoeSole.position.set(0, -0.41, 0.05);
  knee.add(calf, sock, shoe, shoeSole);
  pivot.add(thigh, knee);
  pivot.knee = knee;
  return pivot;
}

function poseAthlete(human, actor, dt) {
  const pose = human.pose;
  const walk = actor.moving ? Math.sin((actor.walkTime || 0) * 10.5) : 0;
  const stride = actor.moving ? Math.abs(Math.sin((actor.walkTime || 0) * 10.5)) : 0;
  const jumping = (actor.y || 0) > 0.04;
  const idleWave = Math.sin(performance.now() * 0.0045 + (actor.x || 0));
  const idle = idleWave * 0.04;
  let leftLegX = jumping ? -0.85 : walk * 0.72;
  let rightLegX = jumping ? -0.55 : -walk * 0.72;
  let leftArmX = -0.38 - walk * 0.95;
  let rightArmX = -0.82 + walk * 0.8;
  let rightArmY = 0.18 + idleWave * 0.1;
  let rightArmZ = 0.42;
  let leftElbowX = -0.5 - Math.abs(walk) * 0.4;
  let rightElbowX = -0.92 + idleWave * 0.12;
  let bodyX = actor.moving ? 0.1 : 0.05 + idle;
  let bob = jumping ? 0 : actor.moving ? stride * 0.045 : idleWave * 0.014;
  const acting = actor.smash > 0 || actor.swing > 0;

  if (actor.smash > 0) {
    const t = 1 - actor.smash / SMASH_TIME;
    if (t < 0.32) {
      const wind = t / 0.32;
      rightArmX = -0.82 - wind * 2.25;
      rightArmZ = 0.42 + wind * 0.7;
      rightArmY = 0.18 - wind * 0.25;
      rightElbowX = -0.92 + wind * 0.55;
      leftArmX = -0.5 - wind * 0.7;
      leftElbowX = -0.7;
      bodyX = -0.1 - wind * 0.14;
      leftLegX = -0.22;
      rightLegX = 0.2;
    } else {
      const slam = Math.min(1, (t - 0.32) / 0.68);
      const ease = slam * slam * (3 - 2 * slam);
      rightArmX = -3.07 + ease * 3.35;
      rightArmZ = 1.12 - ease * 1.35;
      rightArmY = -0.07 + ease * 1.15;
      rightElbowX = -0.37 - ease * 0.2;
      leftArmX = -1.2 + ease * 0.45;
      leftElbowX = -0.85 + ease * 0.2;
      bodyX = 0.26;
      leftLegX = -0.58;
      rightLegX = -0.28;
    }
    bob = 0;
  } else if (actor.swing > 0) {
    const t = 1 - actor.swing / SWING_TIME;
    const wind = Math.min(1, t / 0.26);
    const hit = t < 0.26 ? 0 : Math.min(1, (t - 0.26) / 0.74);
    const arc = Math.sin(hit * Math.PI);
    rightArmX = -0.82 - wind * 0.55 + hit * 0.85;
    rightArmY = 0.18 - wind * 1.15 + hit * 2.25;
    rightArmZ = 0.42 + wind * 0.35 - hit * 0.55;
    rightElbowX = -0.92 - wind * 0.45 + hit * 0.95;
    leftArmX = -0.45 - arc * 0.55;
    leftElbowX = -0.6 - arc * 0.25;
    bodyX = 0.04 + arc * 0.16;
    leftLegX = jumping ? -0.7 : -0.16;
    rightLegX = jumping ? -0.4 : 0.2;
  }

  const blend = 1 - Math.exp(-(dt || 0.016) * (acting ? 28 : 14));
  pose.leftLegX += (leftLegX - pose.leftLegX) * blend;
  pose.rightLegX += (rightLegX - pose.rightLegX) * blend;
  pose.leftArmX += (leftArmX - pose.leftArmX) * blend;
  pose.rightArmX += (rightArmX - pose.rightArmX) * blend;
  pose.rightArmY += (rightArmY - pose.rightArmY) * blend;
  pose.rightArmZ += (rightArmZ - pose.rightArmZ) * blend;
  pose.leftElbowX += (leftElbowX - pose.leftElbowX) * blend;
  pose.rightElbowX += (rightElbowX - pose.rightElbowX) * blend;
  pose.bodyX += (bodyX - pose.bodyX) * blend;
  pose.bob += (bob - pose.bob) * blend;

  human.leftLeg.rotation.x = pose.leftLegX;
  human.rightLeg.rotation.x = pose.rightLegX;
  human.leftArm.rotation.x = pose.leftArmX;
  human.leftArm.rotation.z = actor.moving ? 0.12 : 0.08;
  human.rightArm.rotation.x = pose.rightArmX;
  human.rightArm.rotation.y = pose.rightArmY;
  human.rightArm.rotation.z = pose.rightArmZ;
  human.leftElbow.rotation.x = pose.leftElbowX;
  human.rightElbow.rotation.x = pose.rightElbowX;
  human.group.rotation.x = pose.bodyX;
  human.group.position.y = (actor.y || 0) + pose.bob;
}

function limb(material, radius, length) {
  const pivot = new THREE.Group();
  const mesh = new THREE.Mesh(
    new THREE.CapsuleGeometry(radius, Math.max(0.05, length - radius * 2), 4, 8),
    material
  );
  mesh.position.y = -length / 2;
  pivot.add(mesh);
  return pivot;
}
