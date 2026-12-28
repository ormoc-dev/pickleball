import * as THREE from "three";
import { mergeColored, mergeObjectMeshes, mergeSimple, VERTEX_LAMBERT } from "./mesh-merge.js";

const SKINS = [0xf1c7a1, 0xe0b089, 0xc68642, 0x8d5524, 0x5c3a24, 0xd8a07a];
const HAIRS = [0x1a120c, 0x2a2118, 0x4a2f1b, 0x6b4a2b, 0x111111, 0x8a6232, 0xc9b07a];
const SHIRTS = [
  0xf2efe6, 0x2f5d8c, 0xc4513a, 0x1f8f92, 0xd6e85c, 0x3d4a63, 0xe8b84a, 0x7a4ea3, 0x2f6b4a,
  0xf0d7c2, 0x243044, 0xd96b8a,
];
const PANTS = [0x1d2a44, 0x2c333a, 0x4a3b2a, 0x3f4d3a, 0x5a4634, 0x1a1f28, 0x6b5a48];

export function createGrassTexture() {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  const image = ctx.createImageData(size, size);
  const data = image.data;

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const n =
        fbm(x * 0.018, y * 0.018) * 0.55 +
        fbm(x * 0.055 + 20, y * 0.055) * 0.3 +
        fbm(x * 0.14, y * 0.14 + 8) * 0.15;
      const dry = fbm(x * 0.012 + 40, y * 0.012);
      const i = (y * size + x) * 4;
      const g = 92 + n * 68;
      const r = 46 + n * 38 + dry * 26;
      const b = 28 + n * 24;
      data[i] = r;
      data[i + 1] = g;
      data[i + 2] = b;
      data[i + 3] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);

  for (let i = 0; i < 1400; i += 1) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const h = 4 + Math.random() * 9;
    const lean = (Math.random() - 0.5) * 3.2;
    const shade = 70 + Math.floor(Math.random() * 90);
    ctx.strokeStyle = `rgba(${shade - 28}, ${shade + 42}, ${shade - 18}, ${0.28 + Math.random() * 0.4})`;
    ctx.lineWidth = 0.7 + Math.random() * 0.8;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + lean * 0.4, y - h * 0.55, x + lean, y - h);
    ctx.stroke();
  }

  for (let i = 0; i < 90; i += 1) {
    ctx.fillStyle = `rgba(92, 78, 42, ${0.05 + Math.random() * 0.08})`;
    ctx.beginPath();
    ctx.ellipse(
      Math.random() * size,
      Math.random() * size,
      8 + Math.random() * 22,
      5 + Math.random() * 14,
      Math.random() * Math.PI,
      0,
      Math.PI * 2
    );
    ctx.fill();
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(10, 10);
  texture.anisotropy = 2;
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export function createWornGrassTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#4a7340";
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1400; i += 1) {
    const shade = 60 + Math.floor(Math.random() * 70);
    ctx.fillStyle = `rgba(${shade - 10}, ${shade + 28}, ${shade - 16}, 0.45)`;
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 3);
  }
  for (let i = 0; i < 40; i += 1) {
    ctx.fillStyle = `rgba(120, 98, 58, ${0.08 + Math.random() * 0.12})`;
    ctx.beginPath();
    ctx.ellipse(Math.random() * 256, Math.random() * 256, 10 + Math.random() * 18, 6 + Math.random() * 10, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(4, 6);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function createBarkTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#5a3a22";
  ctx.fillRect(0, 0, 128, 256);
  for (let x = 0; x < 128; x += 1) {
    const wobble = Math.sin(x * 0.35) * 8;
    ctx.fillStyle = x % 7 < 3 ? "rgba(42, 26, 14, 0.45)" : "rgba(122, 82, 48, 0.28)";
    ctx.fillRect(x, 0, 1, 256);
    ctx.fillStyle = "rgba(30, 18, 10, 0.18)";
    ctx.fillRect(x, 40 + wobble, 1, 18);
  }
  for (let i = 0; i < 80; i += 1) {
    ctx.fillStyle = `rgba(20, 12, 8, ${0.12 + Math.random() * 0.2})`;
    ctx.fillRect(Math.random() * 128, Math.random() * 256, 2 + Math.random() * 4, 8 + Math.random() * 22);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(1.4, 2.2);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function createBladeTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");
  ctx.clearRect(0, 0, 64, 128);
  for (let i = 0; i < 9; i += 1) {
    const x = 8 + i * 6 + Math.random() * 2;
    const shade = 70 + Math.floor(Math.random() * 70);
    ctx.strokeStyle = `rgb(${shade - 30}, ${shade + 50}, ${shade - 20})`;
    ctx.lineWidth = 1.6 + Math.random();
    ctx.beginPath();
    ctx.moveTo(x, 126);
    ctx.quadraticCurveTo(x + (Math.random() - 0.5) * 10, 70, x + (Math.random() - 0.5) * 14, 8 + Math.random() * 18);
    ctx.stroke();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function createDirtTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#8a7350";
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1800; i += 1) {
    const shade = 90 + Math.floor(Math.random() * 70);
    ctx.fillStyle = `rgba(${shade + 20}, ${shade}, ${shade - 30}, 0.4)`;
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(8, 8);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export function addParkGround(scene, courtW, courtL) {
  const worn = new THREE.Mesh(
    new THREE.PlaneGeometry(courtW + 5.6, courtL + 5.6),
    new THREE.MeshLambertMaterial({
      map: createWornGrassTexture(),
    })
  );
  worn.rotation.x = -Math.PI / 2;
  worn.position.y = 0.006;
  worn.receiveShadow = true;
  scene.add(worn);

  const dirt = new THREE.Mesh(
    new THREE.RingGeometry(11.4, 13.35, 72),
    new THREE.MeshLambertMaterial({
      map: createDirtTexture(),
    })
  );
  dirt.rotation.x = -Math.PI / 2;
  dirt.position.y = 0.008;
  dirt.receiveShadow = true;
  scene.add(dirt);
}

export function addGrassTufts(scene, courtW, halfL) {
  const geo = new THREE.PlaneGeometry(0.22, 0.34);
  geo.translate(0, 0.17, 0);
  const mat = new THREE.MeshLambertMaterial({
    map: createBladeTexture(),
    transparent: true,
    alphaTest: 0.35,
    side: THREE.DoubleSide,
  });
  const count = 220;
  const tuftGeo = mergeSimple([
    { geometry: geo },
    { geometry: geo, ry: Math.PI / 2 },
  ]);
  const meshA = new THREE.InstancedMesh(tuftGeo, mat, count);
  meshA.castShadow = false;
  meshA.receiveShadow = false;
  meshA.frustumCulled = true;
  const dummy = new THREE.Object3D();
  let placed = 0;
  let guard = 0;
  while (placed < count && guard < count * 8) {
    guard += 1;
    const x = (Math.random() - 0.5) * 46;
    const z = (Math.random() - 0.5) * 46;
    if (blockedGround(x, z, courtW, halfL)) continue;
    const scale = 0.7 + Math.random() * 0.85;
    dummy.position.set(x, 0.01, z);
    dummy.rotation.set(0, Math.random() * Math.PI, (Math.random() - 0.5) * 0.12);
    dummy.scale.setScalar(scale);
    dummy.updateMatrix();
    meshA.setMatrixAt(placed, dummy.matrix);
    placed += 1;
  }
  meshA.count = placed;
  meshA.instanceMatrix.needsUpdate = true;
  scene.add(meshA);
}

function blockedGround(x, z, courtW, halfL) {
  if (Math.abs(x) < courtW / 2 + 2.8 && Math.abs(z) < halfL + 2.8) return true;
  const r = Math.hypot(x, z);
  if (r > 11.2 && r < 13.5) return true;
  if (Math.abs(x) > 6.6 && Math.abs(x) < 10.6 && Math.abs(z) < 8.4) return true;
  if (Math.abs(z) > 9.6 && Math.abs(z) < 12.0 && Math.abs(x) < 7.2) return true;
  return false;
}

export function addRealisticTrees(scene) {
  const bark = createBarkTexture();
  const placements = [
    [-11.2, -12.4, 1.18, "oak"],
    [-13.4, -6.2, 1.02, "pine"],
    [-12.1, 2.1, 1.28, "oak"],
    [-11.4, 9.2, 0.98, "pine"],
    [-14.6, 14.2, 1.22, "oak"],
    [11.3, -13.1, 1.12, "pine"],
    [13.2, -5.2, 1.24, "oak"],
    [12.2, 3.2, 1.04, "pine"],
    [11.1, 10.4, 1.32, "oak"],
    [14.4, 15.1, 1.08, "pine"],
    [-6.2, -16.4, 1.18, "oak"],
    [5.2, -17.2, 1.04, "pine"],
    [-4.4, 16.4, 1.22, "oak"],
    [6.3, 17.1, 1.12, "pine"],
    [-18.2, -2.2, 1.38, "oak"],
    [18.1, 1.2, 1.34, "oak"],
    [-17.2, 8.4, 1.14, "pine"],
    [17.4, -9.2, 1.18, "pine"],
    [0.4, -20.2, 1.28, "oak"],
    [-9.2, 19.2, 1.04, "pine"],
    [9.4, -19.1, 1.22, "oak"],
    [-20.4, 12.4, 1.16, "pine"],
    [20.2, -14.6, 1.2, "oak"],
    [-8.8, -20.4, 0.96, "pine"],
    [16.6, 12.8, 1.1, "oak"],
  ];

  createOak(bark);
  createPine(bark);
  ensureBushGeo();

  const oaks = placements.filter((item) => item[3] === "oak");
  const pines = placements.filter((item) => item[3] === "pine");
  const dummy = new THREE.Object3D();

  function fill(mesh, items, ox = 0, oz = 0, scaleMul = 1) {
    items.forEach(([x, z, scale], i) => {
      dummy.position.set(x + ox, 0, z + oz);
      dummy.rotation.set(0, (x * 0.7 + z) % (Math.PI * 2), 0);
      dummy.scale.setScalar(scale * scaleMul);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    scene.add(mesh);
  }

  fill(new THREE.InstancedMesh(oakBarkGeo, oakBarkMat, oaks.length), oaks);
  fill(new THREE.InstancedMesh(oakFoliageGeo, VERTEX_LAMBERT, oaks.length), oaks);
  fill(new THREE.InstancedMesh(pineTrunkGeo, pineBarkMat, pines.length), pines);
  fill(new THREE.InstancedMesh(pineFoliageGeo, VERTEX_LAMBERT, pines.length), pines);
  fill(
    new THREE.InstancedMesh(bushGeo, VERTEX_LAMBERT, placements.length),
    placements,
    1.1,
    0.6,
    0.55
  );

  scene.userData.parkTrees = [];
  return [];
}

let oakBarkMat = null;
let pineBarkMat = null;
let oakBarkGeo = null;
let oakFoliageGeo = null;
let pineFoliageGeo = null;
let pineTrunkGeo = null;
let bushGeo = null;

function createOak(barkMap) {
  const tree = new THREE.Group();
  if (!oakBarkMat) {
    oakBarkMat = new THREE.MeshLambertMaterial({
      map: barkMap,
      color: 0x8a6238,
    });
  }
  if (!oakBarkGeo) {
    oakBarkGeo = mergeSimple([
      { geometry: new THREE.CylinderGeometry(0.14, 0.28, 2.15, 7), y: 1.05 },
      { geometry: new THREE.CylinderGeometry(0.045, 0.08, 0.9, 5), x: 0.192, y: 1.55, z: 0.07, rz: 0.55, rx: 0.2 },
      { geometry: new THREE.CylinderGeometry(0.045, 0.08, 0.85, 5), x: -0.245, y: 1.7, z: -0.052, rz: -0.7, rx: -0.15 },
      { geometry: new THREE.CylinderGeometry(0.045, 0.08, 0.75, 5), x: 0.052, y: 1.85, z: -0.227, rz: 0.15, rx: -0.65 },
    ]);
  }
  if (!oakFoliageGeo) {
    const greens = [0x2f6a2c, 0x3d7d34, 0x245826, 0x4a8c38, 0x356e2e, 0x1f4f24];
    const clumps = [
      [0, 2.55, 0, 1.05],
      [0.62, 2.28, 0.18, 0.72],
      [-0.58, 2.32, -0.16, 0.78],
      [0.12, 3.05, -0.22, 0.7],
      [-0.18, 2.92, 0.42, 0.66],
      [0.38, 2.72, -0.48, 0.58],
      [-0.42, 2.68, 0.5, 0.6],
      [0.05, 2.18, 0.55, 0.52],
    ];
    oakFoliageGeo = mergeColored(
      clumps.map(([x, y, z, r], i) => ({
        geometry: new THREE.IcosahedronGeometry(r, 0),
        color: greens[i % greens.length],
        x,
        y,
        z,
        sx: 1.05 + (i % 3) * 0.06,
        sy: 0.82 + (i % 2) * 0.08,
        rx: i * 0.4,
        ry: i * 0.7,
        rz: i * 0.2,
      }))
    );
  }
  const trunk = new THREE.Mesh(oakBarkGeo, oakBarkMat);
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  tree.add(trunk);

  const foliage = new THREE.Group();
  const crown = new THREE.Mesh(oakFoliageGeo, VERTEX_LAMBERT);
  crown.castShadow = false;
  crown.receiveShadow = false;
  foliage.add(crown);
  tree.add(foliage);
  tree.userData.foliage = foliage;
  tree.userData.phase = Math.random() * Math.PI * 2;
  return tree;
}

function createPine(barkMap) {
  const tree = new THREE.Group();
  if (!pineBarkMat) {
    pineBarkMat = new THREE.MeshLambertMaterial({
      map: barkMap,
      color: 0x6d4a2c,
    });
  }
  if (!pineFoliageGeo) {
    const needleColors = [0x1c5530, 0x24643a, 0x184828, 0x2c7040];
    const layers = [
      [1.55, 1.22, 1.15],
      [2.15, 1.05, 1.05],
      [2.7, 0.88, 0.98],
      [3.22, 0.7, 0.9],
      [3.68, 0.5, 0.78],
      [4.08, 0.28, 0.62],
    ];
    pineFoliageGeo = mergeColored(
      layers.map(([y, r, h], i) => ({
        geometry: new THREE.ConeGeometry(r, h, 6),
        color: needleColors[i % needleColors.length],
        x: i % 2 === 0 ? 0.04 : -0.03,
        y,
        z: (i % 3) * 0.02,
        ry: i * 0.45,
      }))
    );
  }
  if (!pineTrunkGeo) {
    pineTrunkGeo = new THREE.CylinderGeometry(0.1, 0.2, 1.85, 7);
    pineTrunkGeo.translate(0, 0.9, 0);
  }
  const trunk = new THREE.Mesh(pineTrunkGeo, pineBarkMat);
  trunk.castShadow = true;
  tree.add(trunk);

  const foliage = new THREE.Group();
  const crown = new THREE.Mesh(pineFoliageGeo, VERTEX_LAMBERT);
  crown.castShadow = false;
  crown.receiveShadow = false;
  foliage.add(crown);
  tree.add(foliage);
  tree.userData.foliage = foliage;
  tree.userData.phase = Math.random() * Math.PI * 2;
  return tree;
}

function ensureBushGeo() {
  if (bushGeo) return;
  const mats = [0x2d642c, 0x3a7834, 0x245826];
  bushGeo = mergeColored(
    [0, 1, 2, 3].map((i) => ({
      geometry: new THREE.IcosahedronGeometry(0.38 + (i % 2) * 0.08, 0),
      color: mats[i % mats.length],
      x: (i - 1.5) * 0.18,
      y: 0.28,
      z: (i % 2) * 0.12,
    }))
  );
}

export function createCourtLife(scene, { createHuman, courtW, halfL }) {
  const people = [];
  const trees = scene.userData.parkTrees || [];

  addBleachers(scene, people, createHuman, courtW, halfL);
  addFenceCrowd(scene, people, createHuman, courtW, halfL);
  addBenchSitters(scene, people, createHuman, courtW);
  addWalkers(scene, people, createHuman);

  let cheer = 0;
  let lifeAcc = 0;

  return {
    cheer() {
      cheer = 1.35;
    },
    update(dt, time, camera) {
      cheer = Math.max(0, cheer - dt);
      lifeAcc += dt;
      const step = lifeAcc;
      const doLife = lifeAcc >= 1 / 24;
      if (doLife) lifeAcc = 0;
      if (doLife) {
        for (const tree of trees) {
          const foliage = tree.userData.foliage;
          if (!foliage) continue;
          const phase = tree.userData.phase || 0;
          foliage.rotation.z = Math.sin(time * 0.75 + phase) * 0.028;
          foliage.rotation.x = Math.cos(time * 0.58 + phase) * 0.02;
        }
      }
      for (const person of people) {
        if (person.walker || doLife) person.update(person.walker ? dt : step, time, cheer, camera);
      }
    },
  };
}

function addBleachers(scene, people, createHuman, courtW, halfL) {
  for (const side of [-1, 1]) {
    const stand = createBleacher();
    stand.position.set(side * (courtW / 2 + 5.55), 0, 0);
    stand.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2;
    scene.add(stand);

    const seats = [
      [-2.4, 0.46, 0.18],
      [-1.2, 0.46, 0.18],
      [0.1, 0.46, 0.18],
      [1.4, 0.46, 0.18],
      [2.5, 0.46, 0.18],
      [-1.8, 0.86, 0.76],
      [-0.5, 0.86, 0.76],
      [0.8, 0.86, 0.76],
      [2.1, 0.86, 0.76],
      [-1.1, 1.26, 1.32],
      [0.3, 1.26, 1.32],
      [1.6, 1.26, 1.32],
    ];
    seats.forEach((seat, i) => {
      if (i % 2 === 1) return;
      const human = spawnPerson(createHuman, i + side * 3, "sit");
      const [sx, sy, sz] = seat;
      human.group.position.set(
        stand.position.x + Math.cos(stand.rotation.y) * sx + Math.sin(stand.rotation.y) * sz,
        0,
        stand.position.z - Math.sin(stand.rotation.y) * sx + Math.cos(stand.rotation.y) * sz
      );
      human.group.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2;
      human.seatY = sy;
      scene.add(human.group);
      people.push(makeSpectator(human, "sit"));
    });
  }

  const far = createBleacher();
  far.position.set(0, 0, -(halfL + 3.85));
  scene.add(far);
  [
    [-2.2, 0.46, 0.18],
    [-0.8, 0.46, 0.18],
    [0.7, 0.46, 0.18],
    [2.1, 0.46, 0.18],
    [-1.4, 0.86, 0.76],
    [0.2, 0.86, 0.76],
    [1.5, 0.86, 0.76],
    [-0.6, 1.26, 1.32],
    [0.9, 1.26, 1.32],
  ].forEach((seat, i) => {
    if (i % 2 === 1) return;
    const human = spawnPerson(createHuman, i + 11, "sit");
    human.group.position.set(seat[0], 0, far.position.z + seat[2]);
    human.group.rotation.y = 0;
    human.seatY = seat[1];
    scene.add(human.group);
    people.push(makeSpectator(human, "sit"));
  });
}

function createBleacher() {
  const group = new THREE.Group();
  const wood = new THREE.MeshLambertMaterial({ color: 0x8d6236 });
  const metal = new THREE.MeshLambertMaterial({ color: 0x5a646c });
  const rows = [
    [0.46, 0.0, 6.4],
    [0.86, 0.58, 6.4],
    [1.26, 1.16, 6.4],
  ];
  for (const [y, z, w] of rows) {
    const seat = new THREE.Mesh(new THREE.BoxGeometry(w, 0.08, 0.42), wood);
    seat.position.set(0, y, z);
    seat.castShadow = true;
    seat.receiveShadow = true;
    group.add(seat);
    const riser = new THREE.Mesh(new THREE.BoxGeometry(w, y, 0.08), metal);
    riser.position.set(0, y / 2, z - 0.2);
    group.add(riser);
  }
  for (const x of [-3.05, 3.05]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.5, 1.7), metal);
    rail.position.set(x, 0.75, 0.55);
    rail.castShadow = true;
    group.add(rail);
  }
  return group;
}

function addFenceCrowd(scene, people, createHuman, courtW, halfL) {
  const spots = [
    [-courtW / 2 - 2.55, 4.4, Math.PI / 2],
    [-courtW / 2 - 2.55, -1.6, Math.PI / 2],
    [courtW / 2 + 2.55, 2.2, -Math.PI / 2],
    [courtW / 2 + 2.55, -3.8, -Math.PI / 2],
    [-2.4, -halfL - 2.55, 0],
    [1.8, -halfL - 2.55, 0],
    [-1.2, halfL + 2.55, Math.PI],
    [2.6, halfL + 2.55, Math.PI],
  ];
  spots.forEach(([x, z, yaw], i) => {
    const human = spawnPerson(createHuman, i + 21, "stand");
    human.group.position.set(x, 0, z);
    human.group.rotation.y = yaw;
    scene.add(human.group);
    people.push(makeSpectator(human, "stand"));
  });
}

function addBenchSitters(scene, people, createHuman, courtW) {
  for (const z of [-3.2, 3.2]) {
    const human = spawnPerson(createHuman, z > 0 ? 31 : 32, "sit");
    human.group.position.set(-courtW / 2 - 1.7, 0, z);
    human.group.rotation.y = Math.PI / 2;
    human.seatY = 0.42;
    scene.add(human.group);
    people.push(makeSpectator(human, "sit"));
  }
}

function addWalkers(scene, people, createHuman) {
  const routes = [
    { rx: 12.35, rz: 12.35, speed: 0.18, offset: 0.2, dir: 1 },
    { rx: 12.35, rz: 12.35, speed: 0.15, offset: 2.1, dir: -1 },
    { rx: 12.35, rz: 12.35, speed: 0.2, offset: 4.0, dir: 1 },
    { rx: 15.6, rz: 14.8, speed: 0.13, offset: 0.7, dir: 1 },
    { rx: 15.6, rz: 14.8, speed: 0.16, offset: 3.3, dir: -1 },
  ];
  routes.forEach((route, i) => {
    const human = spawnPerson(createHuman, i + 40, "walk");
    scene.add(human.group);
    people.push(makeWalker(human, route));
  });
}

function spawnPerson(createHuman, seed, pose = "stand") {
  const pick = (list) => list[Math.abs(Math.floor(seed * 17 + list.length * 3)) % list.length];
  const human = createHuman({
    jersey: pick(SHIRTS),
    shorts: pick(PANTS),
    accent: pick(SHIRTS),
    skin: pick(SKINS),
    hair: pick(HAIRS),
    visor: seed % 4 === 0,
    headband: seed % 5 === 0,
    paddle: false,
    lite: true,
  });
  const height = 0.9 + ((seed * 13) % 10) * 0.018;
  human.group.scale.setScalar(height);
  human.group.traverse((child) => {
    if (child.isMesh) {
      child.castShadow = false;
      child.receiveShadow = false;
    }
  });
  if (pose !== "walk") bakeSpectator(human, pose);
  return human;
}

function bakeSpectator(human, pose) {
  if (pose === "sit") {
    human.leftLeg.rotation.x = -1.48;
    human.rightLeg.rotation.x = -1.48;
    if (human.leftKnee) human.leftKnee.rotation.x = 1.42;
    if (human.rightKnee) human.rightKnee.rotation.x = 1.42;
    human.leftArm.rotation.x = -0.42;
    human.rightArm.rotation.x = -0.5;
    human.group.rotation.x = 0.08;
  } else {
    human.leftArm.rotation.x = -0.32;
    human.rightArm.rotation.x = -0.4;
  }
  const baked = new THREE.Mesh(mergeObjectMeshes(human.group), VERTEX_LAMBERT);
  baked.castShadow = false;
  baked.receiveShadow = false;
  while (human.group.children.length) human.group.remove(human.group.children[0]);
  human.group.rotation.x = 0;
  human.group.add(baked);
  human.baked = true;
}

function makeSpectator(human, mode) {
  const phase = Math.random() * Math.PI * 2;
  return {
    walker: false,
    update(dt, time, cheer) {
      poseSpectator(human, mode, time, phase, cheer);
    },
  };
}

function makeWalker(human, route) {
  let angle = route.offset;
  let walkTime = Math.random() * 4;
  return {
    walker: true,
    update(dt) {
      angle += route.speed * route.dir * dt;
      const x = Math.cos(angle) * route.rx;
      const z = Math.sin(angle) * route.rz;
      const nx = Math.cos(angle + 0.04 * route.dir) * route.rx;
      const nz = Math.sin(angle + 0.04 * route.dir) * route.rz;
      human.group.position.set(x, 0, z);
      human.group.rotation.y = Math.atan2(nx - x, nz - z);
      walkTime += dt;
      poseWalker(human, walkTime);
    },
  };
}

function poseSpectator(human, mode, time, phase, cheer) {
  const idle = Math.sin(time * 1.6 + phase);
  const clap = cheer > 0 ? Math.abs(Math.sin(time * 14 + phase)) : 0;
  if (human.baked) {
    if (mode === "sit") {
      const scale = human.group.scale.y || 1;
      human.group.position.y = (human.seatY || 0.46) - 0.9 * scale;
      human.group.rotation.x = 0.08 + idle * 0.02;
      return;
    }
    human.group.position.y = cheer > 0 ? Math.abs(Math.sin(time * 10 + phase)) * 0.08 : idle * 0.01;
    human.group.rotation.x = 0.03;
    return;
  }
  if (mode === "sit") {
    const scale = human.group.scale.y || 1;
    human.leftLeg.rotation.x = -1.48;
    human.rightLeg.rotation.x = -1.48;
    if (human.leftKnee) human.leftKnee.rotation.x = 1.42;
    if (human.rightKnee) human.rightKnee.rotation.x = 1.42;
    human.group.position.y = (human.seatY || 0.46) - 0.9 * scale;
    human.leftArm.rotation.x = cheer > 0 ? -2.15 - clap * 0.35 : -0.42 + idle * 0.05;
    human.rightArm.rotation.x = cheer > 0 ? -2.05 - clap * 0.4 : -0.5 + idle * 0.04;
    human.rightArm.rotation.y = 0.12;
    human.rightArm.rotation.z = 0.18;
    human.leftArm.rotation.z = 0.12;
    human.leftElbow.rotation.x = cheer > 0 ? -0.2 : -0.55;
    human.rightElbow.rotation.x = cheer > 0 ? -0.15 : -0.62;
    human.group.rotation.x = 0.08;
    return;
  }

  human.leftLeg.rotation.x = idle * 0.03;
  human.rightLeg.rotation.x = -idle * 0.03;
  if (human.leftKnee) human.leftKnee.rotation.x = 0.04;
  if (human.rightKnee) human.rightKnee.rotation.x = 0.04;
  human.group.position.y = cheer > 0 ? Math.abs(Math.sin(time * 10 + phase)) * 0.08 : 0;
  human.leftArm.rotation.x = cheer > 0 ? -2.3 - clap * 0.4 : -0.32 + idle * 0.06;
  human.rightArm.rotation.x = cheer > 0 ? -2.2 - clap * 0.35 : -0.4 - idle * 0.05;
  human.leftArm.rotation.z = 0.1;
  human.rightArm.rotation.z = cheer > 0 ? -0.2 : 0.22;
  human.rightArm.rotation.y = 0.1;
  human.leftElbow.rotation.x = cheer > 0 ? -0.15 : -0.45;
  human.rightElbow.rotation.x = cheer > 0 ? -0.12 : -0.7;
  human.group.rotation.x = 0.03;
}

function poseWalker(human, walkTime) {
  const walk = Math.sin(walkTime * 9.2);
  const stride = Math.abs(walk);
  human.leftLeg.rotation.x = walk * 0.7;
  human.rightLeg.rotation.x = -walk * 0.7;
  if (human.leftKnee) human.leftKnee.rotation.x = Math.max(0.08, -walk * 0.55);
  if (human.rightKnee) human.rightKnee.rotation.x = Math.max(0.08, walk * 0.55);
  human.leftArm.rotation.x = -0.28 - walk * 0.55;
  human.rightArm.rotation.x = -0.28 + walk * 0.55;
  human.leftArm.rotation.z = 0.12;
  human.rightArm.rotation.z = -0.18;
  human.rightArm.rotation.y = 0.05;
  human.leftElbow.rotation.x = -0.4;
  human.rightElbow.rotation.x = -0.45;
  human.group.rotation.x = 0.06;
  human.group.position.y = stride * 0.035;
}

function fbm(x, y) {
  return (
    valueNoise(x, y) * 0.55 +
    valueNoise(x * 2.1, y * 2.1) * 0.3 +
    valueNoise(x * 4.3, y * 4.3) * 0.15
  );
}

function valueNoise(x, y) {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = x - x0;
  const fy = y - y0;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const n00 = hash(x0, y0);
  const n10 = hash(x0 + 1, y0);
  const n01 = hash(x0, y0 + 1);
  const n11 = hash(x0 + 1, y0 + 1);
  const nx0 = n00 + (n10 - n00) * sx;
  const nx1 = n01 + (n11 - n01) * sx;
  return nx0 + (nx1 - nx0) * sy;
}

function hash(x, y) {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return n - Math.floor(n);
}
