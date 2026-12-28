import * as THREE from "three";
import { mergeColored, VERTEX_LAMBERT } from "./mesh-merge.js";

const TAU = Math.PI * 2;
const TRACK = 12.35;
const SEAT = 0.46; // Top of the park benches, not the centre of the plank.
const RISE = 0.4;
const PITCH = 0.89;
const { clamp, lerp, smoothstep } = THREE.MathUtils;
const SKIN = [0x915637, 0xefb482, 0x683e30, 0xb97850, 0xe4a47c, 0xca8a5f, 0xf0c3a3];
const HAIR = [0x251c1c, 0x493024, 0x302421, 0x9e5835, 0x1d2026, 0xc39055];
const TOPS = [0x276d73, 0xe66e4b, 0x364863, 0xf2e3c6, 0x99536d, 0x4186bc, 0xd89c37, 0x498665, 0xb8a1d0, 0xb04039];
const BOTTOMS = [0x283747, 0x466183, 0xb6a080, 0x39323e, 0x505a4a];
const WHITE = 0xf4efe4;
const INK = 0x22212a;

function bleacher(rows) {
  const geometry = new THREE.BoxGeometry();
  const parts = [];
  const steel = 0x546771;
  const edge = 0xabb8ba;
  const bar = (color, x, y, z, sx, sy, sz, rx = 0) =>
    parts.push({ geometry, color, x, y, z, sx, sy, sz, rx });
  for (let row = 0; row < rows; row++) {
    const y = SEAT + RISE * row;
    const z = -PITCH * row;
    bar(0xa5673c, 0, y - 0.035, z - 0.095, 6.2, 0.07, 0.18);
    bar(0xc78650, 0, y - 0.035, z + 0.095, 6.2, 0.07, 0.18);
    bar(steel, 0, y - 0.11, z, 6.1, 0.09, 0.14);
    if (row) {
      bar(steel, 0, y - SEAT - 0.04, z + 0.46, 6.2, 0.08, 0.46);
      bar(edge, 0, y - SEAT - 0.025, z + 0.69, 6.2, 0.05, 0.025);
    }
    for (const x of [-3, -1, 1, 3]) {
      bar(steel, x, y / 2 - 0.04, z, 0.075, y - 0.08, 0.085);
      bar(steel, x, y - 0.11, z, 0.07, 0.08, 0.36);
      if (row) bar(steel, x, y - SEAT - 0.12, z + PITCH / 2, 0.07, 0.08, PITCH);
    }
  }
  const back = -(rows - 1) * PITCH - 0.26;
  const height = SEAT + RISE * (rows - 1) + 0.53;
  for (const x of [-3.04, 3.04]) {
    bar(steel, x, height / 2, back, 0.065, height, 0.065);
    bar(steel, x, 0.49, 0.23, 0.06, 0.98, 0.06);
    const depth = 0.23 - back;
    bar(edge, x, (height + 0.98) / 2, back + depth / 2, 0.075, 0.065,
      Math.hypot(depth, height - 0.98), Math.atan2(height - 0.98, depth));
    bar(steel, x, 0.04, back + depth / 2, 0.085, 0.08, depth);
  }
  for (const y of [height, height - 0.32]) bar(edge, 0, y, back, 6.16, 0.065, 0.065);
  const result = mergeColored(parts);
  geometry.dispose();
  return result;
}

// The joints are transform-only, outside the scene graph. All people share one
// instanced draw per shape, with immutable colours and local attachment points.
function population(group, lowPower) {
  const n = lowPower ? 8 : 12;
  const profile = points => new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(r, y)), n);
  const shapes = {
    oval: new THREE.SphereGeometry(1, lowPower ? 6 : 8, lowPower ? 4 : 6),
    taper: new THREE.CylinderGeometry(1, 0.72, 1, lowPower ? 6 : 8),
    tube: new THREE.CylinderGeometry(1, 1, 1, n),
    box: new THREE.BoxGeometry(),
    shirt: profile([[0, 0.02], [0.91, 0.02], [0.84, 0.19], [1, 0.4], [1, 0.49], [0.78, 0.54], [0.33, 0.565]]),
    face: profile([[0, -0.018], [0.53, -0.008], [0.83, 0.038], [1, 0.09], [0.99, 0.147], [0.86, 0.19], [0.56, 0.222], [0, 0.234]]),
    shade: new THREE.CircleGeometry(1, 12),
  };
  const material = new THREE.MeshLambertMaterial();
  const shadow = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.22, depthWrite: false });
  const batches = [];
  const byShape = {};
  const local = new THREE.Object3D();
  const world = new THREE.Matrix4();
  const hidden = new THREE.Matrix4().makeTranslation(0, -10000, 0);

  function add(root, joint, shape, color, x, y, z, sx, sy, sz, rx = 0, ry = 0, rz = 0) {
    local.position.set(x, y, z);
    local.scale.set(sx, sy, sz);
    local.rotation.set(rx, ry, rz);
    local.updateMatrix();
    (byShape[shape] ??= []).push({ root, joint, color, offset: local.matrix.clone() });
  }

  function finish() {
    const tint = new THREE.Color();
    for (const [shape, parts] of Object.entries(byShape)) {
      const mesh = new THREE.InstancedMesh(shapes[shape], shape === "shade" ? shadow : material, parts.length);
      mesh.frustumCulled = false; // The track encircles the camera; its occupants move continuously.
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      parts.forEach((part, i) => mesh.setColorAt(i, tint.set(part.color)));
      group.add(mesh);
      batches.push({ mesh, parts });
    }
  }

  function upload() {
    for (let b = 0; b < batches.length; b++) {
      const { mesh, parts } = batches[b];
      for (let i = 0; i < parts.length; i++) {
        const { root, joint, offset } = parts[i];
        mesh.setMatrixAt(i, root.visible ? world.multiplyMatrices(joint.matrixWorld, offset) : hidden);
      }
      mesh.instanceMatrix.needsUpdate = true;
    }
  }
  return { add, finish, upload };
}

function portrait(add, head, id, skin, accent) {
  const style = id % 9;
  const grey = style === 6 || id % 7 === 3;
  const hair = grey ? (id % 2 ? 0xc4bbae : 0x79716c) : HAIR[(id * 5) % HAIR.length];
  const width = 0.091 + (id % 4) * 0.004;
  const oval = add.bind(null, head, "oval");
  add(head, "face", skin, 0, 0, 0, width, 1, 0.108);
  for (const s of [-1, 1]) {
    oval(skin, s * width, 0.083, -0.006, 0.017, 0.03, 0.019);
    oval(INK, s * 0.039, 0.103, 0.099, 0.009, 0.011, 0.007);
    oval(hair, s * 0.04, 0.123, 0.099, 0.022, 0.005, 0.006, 0, 0, -s * 0.09);
    if (id % 5 === 2) {
      oval(0x243446, s * 0.043, 0.101, 0.106, 0.041, 0.027, 0.012);
      add(head, "box", INK, s * width, 0.108, 0.052, 0.008, 0.009, 0.12, 0, -s * 0.18);
    }
  }
  if (id % 5 === 2) add(head, "box", INK, 0, 0.104, 0.11, 0.035, 0.009, 0.009);
  oval(skin, 0, 0.078, 0.107, 0.015, 0.024, 0.018);
  oval(0x753e37, 0, 0.037, 0.09, 0.024, 0.005, 0.006);
  if (style === 4 || style === 6) {
    oval(hair, 0, 0.051, 0.095, 0.039, 0.009, 0.009);
    if (style === 4) oval(hair, 0, 0.008, 0.045, 0.073, 0.044, 0.052);
  }

  // The hairline slopes back from the forehead to the nape.
  if (style !== 6) oval(hair, 0, 0.167, -0.019, width + 0.008, 0.09, 0.114, -0.45);
  oval(hair, 0, 0.117, -0.067, width, 0.095, 0.056);
  if (style === 0 || style === 5) {
    const cap = style === 0 ? accent : WHITE;
    oval(cap, 0, 0.178, -0.004, 0.117, 0.098, 0.131);
    oval(cap, 0, 0.154, 0.116, 0.113, 0.012, 0.092, 0.09);
    oval(style === 0 ? WHITE : accent, 0, 0.201, 0.124, 0.021, 0.021, 0.006);
  } else if (style === 1 || style === 7) {
    oval(hair, 0, 0.218, -0.107, 0.066, 0.066, 0.063);
    if (style === 7) oval(hair, 0, 0.109, -0.151, 0.049, 0.139, 0.045, 0.26);
  } else if (style === 2) {
    for (const s of [-1, 1]) oval(hair, s * width, 0.096, -0.025, 0.034, 0.136, 0.089);
  } else if (style === 3) {
    for (let i = 0; i < 7; i++) {
      oval(hair, 0.079 * Math.sin(i * TAU / 7), 0.195 + 0.012 * (i % 2),
        0.085 * Math.cos(i * TAU / 7), 0.059, 0.071, 0.058);
    }
  } else if (style === 8) {
    oval(hair, -0.023, 0.195, 0.06, 0.105, 0.053, 0.065, 0, 0, 0.32);
  }
}

function joint(parent, x = 0, y = 0, z = 0) {
  const node = new THREE.Object3D();
  node.position.set(x, y, z);
  parent.add(node);
  return node;
}

function person(batch, id, walking) {
  const root = new THREE.Object3D();
  const add = batch.add.bind(null, root);
  const size = 0.92 + ((id * 7) % 13) * 0.012;
  root.scale.setScalar(size);
  const hip = joint(root);
  const torso = joint(hip);
  const head = joint(torso, 0, 0.625, 0.016);
  const top = TOPS[(id * 7) % TOPS.length];
  const accent = TOPS[(id * 7 + 3) % TOPS.length];
  const pants = BOTTOMS[(id * 3 + Math.floor(id / 5)) % BOTTOMS.length];
  const skin = SKIN[(id * 3) % SKIN.length];
  const shorts = walking || id % 4 < 2;
  const jacket = !walking && id % 4 === 3;
  const width = 0.174 + ((id * 5) % 7) * 0.006;
  const depth = 0.111 + (id % 3) * 0.009;
  add(root, "shade", 0x152326, 0, 0.003, walking ? 0 : 0.45, 0.31, 0.18, 1, -Math.PI / 2);
  add(hip, "oval", pants, 0, 0, 0, 0.183, 0.11, 0.123);
  add(torso, "shirt", top, 0, 0, 0, width, 1, depth);
  add(torso, "tube", skin, 0, 0.588, 0.009, 0.062, 0.118, 0.062);
  add(torso, "tube", id % 2 ? accent : WHITE, 0, 0.555, 0, 0.087, 0.027, 0.082);
  if (jacket) {
    add(torso, "box", WHITE, 0, 0.315, depth * 0.94, 0.015, 0.452, 0.014, 0.068);
    add(torso, "oval", top, 0, 0.515, -0.112, 0.143, 0.08, 0.078);
  } else if (id % 3 === 1) {
    add(torso, "tube", WHITE, 0, 0.401, 0, width + 0.003, 0.052, depth + 0.002);
    add(torso, "tube", accent, 0, 0.353, 0, width * 0.99, 0.021, depth);
  } else {
    add(torso, "box", WHITE, 0.082, 0.414, depth * 0.89, 0.045, 0.025, 0.012, 0, 0.28, 0.16);
  }
  portrait(add, head, id, skin, accent);
  const limbs = [];
  for (const s of [-1, 1]) {
    const arm = joint(torso, s * width, 0.487);
    const forearm = joint(torso);
    const thigh = joint(hip, s * 0.092);
    const shin = joint(hip);
    const shoe = joint(root);
    const sleeve = walking && id % 2 === 0 ? skin : top;
    add(arm, "oval", sleeve, 0, -0.014, 0, 0.071, 0.075, 0.076);
    add(arm, "taper", jacket ? top : skin, 0, -0.16, 0, 0.063, 0.31, 0.063);
    if (sleeve !== skin) add(arm, "taper", top, 0, -0.079, 0, 0.078, 0.19, 0.081);
    add(forearm, "oval", jacket ? top : skin, 0, 0, 0, 0.048, 0.048, 0.049);
    add(forearm, "taper", jacket ? top : skin, 0, -0.131, 0, 0.05, 0.266, 0.048);
    if (s > 0 && id % 3) add(forearm, "tube", INK, 0, -0.231, 0, 0.041, 0.028, 0.041);
    add(forearm, "oval", skin, 0, -0.308, 0, 0.037, 0.074, 0.048);

    // Leg joints scale along local -Y from hip to knee and knee to ankle.
    add(thigh, "taper", shorts ? skin : pants, 0, -0.5, 0, 0.087, 1, 0.089);
    if (shorts) add(thigh, "taper", pants, 0, -0.32, 0, 0.099, 0.71, 0.099);
    add(shin, "oval", shorts ? skin : pants, 0, 0, 0, 0.064, 0.16, 0.065);
    add(shin, "taper", shorts ? skin : pants, 0, -0.5, 0, 0.067, 1, 0.065);
    if (shorts) add(shin, "tube", WHITE, 0, -0.888, 0, 0.052, 0.28, 0.053);
    const trainer = id % 3 === 0 ? INK : id % 3 === 1 ? WHITE : accent;
    add(shoe, "tube", WHITE, 0, 0.016, 0.054, 0.064, 0.032, 0.138);
    add(shoe, "oval", trainer, 0, 0.051, 0.055, 0.064, 0.047, 0.137);
    add(shoe, "oval", trainer, 0, 0.082, 0, 0.061, 0.052, 0.074);
    add(shoe, "box", trainer === WHITE ? accent : WHITE, 0, 0.093, 0.074, 0.078, 0.01, 0.029, 0.26);
    // Leave a palm's width on each side of the centreline at clap contact.
    const contact = Math.asin((width + 0.31 * Math.sin(0.12) - 0.047) / 0.308);
    limbs.push({ s, arm, forearm, thigh, shin, shoe, contact });
  }
  return { root, hip, torso, head, limbs, id, size, phase: (id * 2.4) % TAU, yaw: 0, pitch: 0 };
}

const down = new THREE.Vector3(0, -1, 0);
const direction = new THREE.Vector3();
function segment(node, end) {
  direction.subVectors(end, node.position);
  node.scale.y = direction.length();
  node.quaternion.setFromUnitVectors(down, direction.normalize());
}

const ankle = new THREE.Vector3();
function leg(p, limb, x, y, z, kneeY, kneeZ) {
  const { s, thigh, shin, shoe } = limb;
  shoe.position.set(s * x, y, z);
  shin.position.set(s * (x + 0.092) / 2, kneeY, kneeZ);
  ankle.set(shoe.position.x, y + 0.086 - p.hip.position.y, z);
  segment(thigh, shin.position);
  segment(shin, ankle);
}

function seat(p, x, floor, z, yaw, seatTop = floor + SEAT) {
  p.root.position.set(x, floor, z);
  p.root.rotation.y = yaw;
  p.hip.position.y = (seatTop - floor) / p.size + 0.11;
  for (const limb of p.limbs) {
    const flare = (p.id % 3) * 0.032;
    limb.shoe.rotation.y = limb.s * (0.08 + flare * 2);
    leg(p, limb, 0.11 + flare, 0, 0.39 + 0.044 * limb.s * Math.sin(p.phase), -0.023, 0.418);
  }
}

function reach(limb, lift, spread, bend, inward) {
  const { s, arm, forearm } = limb;
  arm.rotation.set(-lift, 0, s * spread);
  forearm.position.set(0, -0.31, 0).applyQuaternion(arm.quaternion).add(arm.position);
  forearm.rotation.set(-bend, 0, -s * inward);
}

function watch(p, dt, time, reaction, ball) {
  const { root, torso, head, phase, id } = p;
  const delay = reaction - (id * 0.137) % 0.42;
  const duration = 1.05 + (id % 5) * 0.16;
  const energy = smoothstep(delay, 0, 0.26) * (1 - smoothstep(delay, duration - 0.32, duration));
  const beat = Math.sin(delay * (9.5 + id % 4));
  const idle = Math.sin(time * 1.65 + phase);
  torso.rotation.x = 0.085 + (id % 3) * 0.071 + idle * 0.018 - energy * 0.16;
  torso.rotation.z = 0.043 * Math.sin(phase + time * 0.68);
  const dx = (ball?.x ?? 0) - root.position.x;
  const dz = (ball?.z ?? 0) - root.position.z;
  const dy = (ball?.y ?? 1) - root.position.y - (p.hip.position.y + 0.72) * p.size;
  const angle = Math.atan2(dx, dz) - root.rotation.y;
  const follow = 1 - Math.exp(-dt * (6 + id % 5));
  p.yaw += (clamp(Math.atan2(Math.sin(angle), Math.cos(angle)), -1.1, 1.1) - p.yaw) * follow;
  p.pitch += (clamp(-Math.atan2(dy, Math.hypot(dx, dz)), -0.52, 0.43) - p.pitch) * follow;
  torso.rotation.y = p.yaw * 0.22;
  head.rotation.set(p.pitch - torso.rotation.x + energy * beat * 0.054, p.yaw * 0.78, idle * 0.032, "YXZ");
  for (let i = 0; i < 2; i++) {
    const limb = p.limbs[i];
    const raise = id % 4 === 0 || (id % 4 === 1 && i === 1);
    const chin = id % 6 === 2 && i === 0;
    const rest = chin ? 0.56 : 0.21 + 0.068 * Math.sin(phase + limb.s);
    const clap = Math.abs(beat);
    reach(limb, lerp(rest, raise ? 2.48 + beat * 0.21 : 0.62, energy),
      lerp(chin ? 0.01 : 0.17, raise ? 0.38 : 0.12, energy),
      lerp(chin ? 3.28 : 1.68 + 0.045 * idle, raise ? 3.15 + beat * 0.24 : 2.56, energy),
      lerp(chin ? 0.48 : 0.33 + 0.15 * Math.cos(phase), raise ? 0.15 : limb.contact - 0.46 * clap, energy));
  }
}

function stride(p, time, index, count) {
  // Offset interval runs keep everyone on the centreline without overtaking.
  const cycle = time * 0.21 + index * TAU / count;
  const distance = 1.88 * time + 3.55 * Math.sin(cycle);
  const angle = 0.4 + index * TAU / count + distance / TRACK;
  const jog = smoothstep(Math.cos(cycle), -0.15, 0.65);
  const step = distance / 1.57 + p.phase;
  const stance = lerp(0.52, 0.36, jog);
  p.root.position.set(Math.cos(angle) * TRACK, 0.008, Math.sin(angle) * TRACK);
  p.root.rotation.y = -angle;
  p.hip.position.y = 0.895 + (0.03 - jog * 0.076) * Math.cos((step - stance / 2) * TAU * 2);
  p.torso.rotation.x = 0.045 + jog * 0.115;
  p.torso.rotation.y = 0.095 * Math.sin(step * TAU);
  p.head.rotation.x = -p.torso.rotation.x;
  for (let i = 0; i < 2; i++) {
    const limb = p.limbs[i];
    const u = (step + i * 0.5) % 1;
    const swing = Math.max(0, (u - stance) / (1 - stance));
    const z = 1.57 / p.size * (stance / 2 - u + smoothstep(swing, 0, 1));
    const lift = Math.sin(swing * Math.PI) ** 2 * (0.115 + jog * 0.2);
    const drop = p.hip.position.y - lift - 0.086;
    const length = Math.hypot(drop, z);
    const bend = Math.sqrt(Math.max(0, 0.44 ** 2 - length ** 2 / 4)) / length;
    leg(p, limb, 0.092, lift, z, -drop / 2 + z * bend, z / 2 + drop * bend);
    const swingArm = -Math.cos((u - stance / 2 + 0.25) * TAU) * (0.34 + 0.24 * jog);
    reach(limb, swingArm - 0.17 - 0.27 * jog, 0.12, swingArm + 0.3 + 0.93 * jog, 0.1);
  }
}

export function createCrowd(scene, courtW, halfL, lowPower) {
  const group = new THREE.Group();
  group.visible = false;
  scene.add(group);
  const batch = population(group, lowPower);
  const fans = [];
  const walkers = [];
  const stands = [];
  const sideStand = bleacher(3);
  const slots = [[-2.38, -1.51, 0.04, 0.98, 2.34], [-1.91, -0.62, 0.47, 1.85], [-2.31, -1.38, 0.86, 1.74]];
  for (const side of [-1, 1, 0]) {
    // Two rows behind the baseline leave the entire running lane clear.
    const rows = side ? 3 : 2;
    const stand = new THREE.Mesh(side ? sideStand : bleacher(rows), VERTEX_LAMBERT);
    stand.position.set(side * (courtW / 2 + 4.45), 0, side ? 0 : -halfL - 3.09);
    stand.rotation.y = -side * Math.PI / 2;
    stand.receiveShadow = !lowPower;
    group.add(stand);
    stands.push(stand);
    for (let row = 0; row < rows; row++) {
      slots[row].forEach((slot, i) => {
        if (lowPower && (i + row + side + 1) % 3 === 1) return;
        const p = person(batch, fans.length, false);
        const along = side < 0 ? -slot : slot;
        const depth = 0.023 - row * PITCH;
        seat(p, stand.position.x + (side ? -side * depth : along), row * RISE,
          stand.position.z + (side ? side * along : depth), stand.rotation.y);
        p.stand = stand;
        fans.push(p);
      });
    }
  }
  for (const z of [-3.2, 3.2]) {
    const p = person(batch, fans.length, false);
    seat(p, -courtW / 2 - 1.67, 0.006, z, Math.PI / 2, SEAT);
    fans.push(p);
  }
  for (let i = 0; i < (lowPower ? 3 : 5); i++) walkers.push(person(batch, 40 + i, true));
  batch.finish();

  let reaction = 10;
  let elapsed = 0;
  let lastView = -1;
  const interval = 1 / (lowPower ? 16 : 30);
  return {
    cheer() {
      reaction = 0;
    },
    update(dt, time, camera, playing, ball) {
      group.visible = playing;
      if (!playing) {
        lastView = -1;
        reaction = 10;
        return;
      }
      const { x, z } = camera.position;
      const view = z < -halfL - 2 ? 2 : x > courtW / 2 + 1 ? 1 : x < -courtW / 2 - 1 ? 0 : 3;
      elapsed += dt;
      reaction += dt;
      if (lastView === view && elapsed < interval) return;
      lastView = view;
      for (let i = 0; i < stands.length; i++) stands[i].visible = i !== view;
      for (let i = 0; i < fans.length; i++) {
        const p = fans[i];
        const nearBench = ball && ball.x < -courtW / 2 - 0.38 && Math.abs(ball.z - p.root.position.z) < 1.25;
        p.root.visible = p.stand ? p.stand.visible : view !== 0 && !nearBench;
        if (!p.root.visible) continue;
        watch(p, elapsed, time, reaction, ball);
        p.root.updateMatrixWorld();
      }
      for (let i = 0; i < walkers.length; i++) {
        const p = walkers[i];
        stride(p, time, i, walkers.length);
        const pos = p.root.position;
        p.root.visible = pos.x * x + pos.z * z < TRACK * (TRACK - 1.5);
        if (p.root.visible) p.root.updateMatrixWorld();
      }
      batch.upload();
      elapsed = 0;
    },
  };
}
