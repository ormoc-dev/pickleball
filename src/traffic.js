import * as THREE from "three";
import { mergeColored, VERTEX_LAMBERT } from "./mesh-merge.js";

const ROAD_Z = -19;
const SURFACE = 0.016;
const LOOP = 134;
const RUBBER = 0x171b24;
const STEEL = 0xa9bbc6;
const GLASS = 0x254359;
const WHITE = 0xfff5db;

function roadGeometry() {
  const geometry = new THREE.PlaneGeometry();
  const strips = [];
  function stripe(z, width, color, lift = 0, x = 0, length = 140) {
    strips.push({ geometry, color, x, y: lift, z, rx: -Math.PI / 2, sx: length, sy: width });
  }
  stripe(0, 6.1, 0x555d66);
  for (const side of [-1, 1]) {
    stripe(side * 3.14, 0.18, 0xb4afa1);
    stripe(side * 3.36, 0.26, 0x809854);
    stripe(side * 2.86, 0.105, WHITE, 0.006);
    for (const track of [0.8, 2.25]) stripe(side * track, 0.38, 0x505861, 0.003);
  }
  for (let x = -66; x <= 66; x += 6) stripe(0, 0.14, 0xffd16a, 0.006, x, 2.8);
  return mergeColored(strips);
}

// All models face +X, with the wheel axles along Z. Merge each rigid assembly once.
function model(lowPower) {
  const parts = [];
  const cube = new THREE.BoxGeometry();
  const sphere = new THREE.SphereGeometry(1, lowPower ? 7 : 10, lowPower ? 5 : 7);
  const disc = new THREE.CylinderGeometry(1, 1, 1, lowPower ? 12 : 18).rotateX(Math.PI / 2);
  function box(color, x, y, z, sx, sy, sz, rz = 0) {
    parts.push({ geometry: cube, color, x, y, z, sx, sy, sz, rz });
  }
  function oval(color, x, y, z, sx, sy, sz, rz = 0) {
    parts.push({ geometry: sphere, color, x, y, z, sx, sy, sz, rz });
  }
  function bar(color, x1, y1, x2, y2, z, width, depth = width) {
    box(color, (x1 + x2) / 2, (y1 + y2) / 2, z,
      Math.hypot(x2 - x1, y2 - y1) + width * 0.4, width, depth, Math.atan2(y2 - y1, x2 - x1));
  }
  function axle(color, radius, depth) {
    parts.push({ geometry: disc, color, sx: radius, sy: radius, sz: depth });
  }
  return { parts, box, oval, bar, axle };
}

function wheelGeometry(bike, lowPower) {
  const { parts, box, axle } = model(lowPower);
  if (bike) {
    const segments = lowPower ? 12 : 18;
    parts.push({ geometry: new THREE.TorusGeometry(0.26, 0.06, 6, segments), color: RUBBER });
    parts.push({ geometry: new THREE.TorusGeometry(0.206, 0.02, 4, segments), color: STEEL });
    axle(0x596473, 0.085, 0.12);
  } else {
    axle(RUBBER, 0.32, 0.2);
    axle(0x4b5663, 0.215, 0.21);
  }
  for (let i = 0; i < 3; i++) {
    box(STEEL, 0, 0, 0, 0.41, bike ? 0.03 : 0.058, bike ? 0.035 : 0.22, i * Math.PI / 3);
  }
  axle(WHITE, 0.058, bike ? 0.14 : 0.23);
  return mergeColored(parts);
}

function motorcycle(paint, jacket, helmet, lowPower) {
  const { parts, box, oval, bar } = model(lowPower);
  // Swing arm, engine, tank, stepped saddle and upswept tail.
  bar(0x505c69, -0.71, 0.32, 0.04, 0.43, 0, 0.085, 0.16);
  bar(paint, -0.78, 0.8, -0.08, 0.61, 0, 0.15, 0.32);
  box(0xf43d32, -0.81, 0.81, 0, 0.09, 0.09, 0.26);
  oval(0x414b56, -0.01, 0.48, 0, 0.29, 0.23, 0.2);
  oval(paint, 0.2, 0.775, 0, 0.325, 0.19, 0.22, 0.21);
  box(RUBBER, -0.32, 0.765, 0, 0.57, 0.1, 0.36, -0.1);
  oval(paint, 0.705, 0.635, 0, 0.23, 0.045, 0.1);
  oval(paint, 0.59, 0.915, 0, 0.14, 0.145, 0.165);
  oval(WHITE, 0.679, 0.92, 0, 0.075, 0.108, 0.14);
  box(RUBBER, 0.43, 1.035, 0, 0.065, 0.06, 0.73);
  for (const s of [-1, 1]) {
    bar(STEEL, 0.71, 0.32, 0.45, 1.04, s * 0.095, 0.054);
    bar(STEEL, -0.74, 0.45, -0.2, 0.32, s * 0.19, 0.09);
    bar(RUBBER, 0.45, 1.05, 0.5, 1.21, s * 0.32, 0.025);
    oval(GLASS, 0.5, 1.21, s * 0.32, 0.058, 0.044, 0.045);
    // Bent knees, boots on pegs and gloved hands on the grips.
    bar(0x263954, -0.24, 0.88, 0.14, 0.67, s * 0.19, 0.155);
    bar(0x263954, 0.14, 0.67, -0.07, 0.385, s * 0.2, 0.118);
    box(RUBBER, -0.01, 0.37, s * 0.21, 0.245, 0.107, 0.13);
    bar(jacket, -0.045, 1.314, 0.125, 1.075, s * 0.19, 0.117);
    bar(jacket, 0.125, 1.075, 0.4, 1.045, s * 0.225, 0.091);
    oval(RUBBER, 0.425, 1.05, s * 0.245, 0.084, 0.066, 0.071);
  }
  oval(0x263954, -0.245, 0.87, 0, 0.19, 0.134, 0.208);
  oval(jacket, -0.155, 1.145, 0, 0.179, 0.345, 0.235, -0.405);
  bar(RUBBER, -0.355, 1.01, -0.21, 1.34, 0, 0.13, 0.31);
  oval(helmet, 0.055, 1.57, 0, 0.197, 0.208, 0.177, -0.12);
  oval(0x122639, 0.153, 1.585, 0, 0.128, 0.098, 0.177, -0.12);
  oval(0x88cde1, 0.192, 1.625, 0, 0.083, 0.022, 0.158, -0.12);
  return mergeColored(parts);
}

function car(paint, hatchback, lowPower) {
  const { parts, box, bar } = model(lowPower);
  // Taper the footprint at the bumpers and rake the windscreen into the roof.
  const rear = hatchback ? -1.9 : -2.13;
  const roof = hatchback ? 1.55 : 1.415;
  const back = hatchback ? -1.44 : -0.99;
  const profile = new THREE.Shape();
  profile.moveTo(rear, 0.24);
  for (const [x, y] of [[2.07, 0.24], [2.15, 0.41], [2.1, 0.72],
    [1.02, 0.89], [rear + 0.12, 0.956], [rear - 0.025, 0.68]]) profile.lineTo(x, y);
  const body = new THREE.ExtrudeGeometry(profile, {
    depth: 1.56, bevelSegments: 1, bevelSize: 0.065, bevelThickness: 0.085,
  }).translate(0, 0, -0.78);
  parts.push({ geometry: body, color: paint });
  const cabin = new THREE.Shape();
  cabin.moveTo(-1.74, 0.89);
  cabin.lineTo(1.17, 0.89);
  cabin.lineTo(0.385, roof);
  cabin.lineTo(back, roof);
  const windows = new THREE.ExtrudeGeometry(cabin, {
    depth: 1.38, bevelSegments: 1, bevelSize: 0.035, bevelThickness: 0.08,
  }).translate(0, 0, -0.69);
  parts.push({ geometry: windows, color: GLASS });
  box(paint, (back + 0.385) / 2, roof + 0.025, 0, 0.49 - back, 0.095, 1.48);
  box(RUBBER, 2.182, 0.47, 0, 0.07, 0.19, 1.23);
  box(WHITE, rear - 0.091, 0.54, 0, 0.021, 0.14, 0.44);
  for (const s of [-1, 1]) {
    const z = s * 0.76;
    bar(paint, -1.74, 0.925, back, roof, z, 0.105);
    bar(paint, 1.165, 0.92, 0.385, roof, z, 0.081);
    box(RUBBER, -0.297, (roof + 0.92) / 2, z, 0.102, roof - 0.92, 0.084);
    box(paint, 0.89, 1.008, s * 0.915, 0.195, 0.11, 0.245);
    box(0xe83b2c, rear + 0.078, 0.734, s * 0.753, 0.295, 0.162, 0.24);
    box(WHITE, 1.982, 0.678, s * 0.732, 0.316, 0.134, 0.29, -0.1);
    box(RUBBER, 0, 0.25, s * 0.85, 2.39, 0.097, 0.06);
    for (const x of [-1.17, -0.054]) box(STEEL, x, 0.81, s * 0.867, 0.177, 0.037, 0.025);
  }
  return mergeColored(parts);
}

function shadowMaterial() {
  const size = 32;
  const pixels = new Uint8Array(size * size * 4).fill(255);
  for (let i = 0; i < size * size; i++) {
    const x = ((i % size) + 0.5) / size * 2 - 1;
    const y = (Math.floor(i / size) + 0.5) / size * 2 - 1;
    pixels[i * 4 + 3] = 160 * Math.max(0, 1 - x ** 4 - y ** 4) ** 2;
  }
  const map = new THREE.DataTexture(pixels, size, size);
  map.magFilter = map.minFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  return new THREE.MeshBasicMaterial({ color: 0x101522, map, transparent: true, depthWrite: false });
}

export function createTraffic(scene, lowPower) {
  const road = new THREE.Mesh(roadGeometry(), VERTEX_LAMBERT);
  road.position.set(0, SURFACE, ROAD_Z);
  road.receiveShadow = true;
  scene.add(road);

  const batches = [];
  function batch(geometry, count, material = VERTEX_LAMBERT) {
    const mesh = new THREE.InstancedMesh(geometry, material, count);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    // The whole moving batch spans the road; its first-frame bounds won't stay valid.
    mesh.frustumCulled = false;
    scene.add(mesh);
    batches.push(mesh);
    return mesh;
  }
  const bodies = [
    batch(motorcycle(0xe73a27, 0xf6a323, 0xfffcf1, lowPower), 5),
    batch(motorcycle(0x179f99, 0x2573be, 0xffce38, lowPower), 5),
    batch(car(0xeee8da, false, lowPower), 5),
    batch(car(0x3889ba, true, lowPower), 5),
  ];
  const bikeWheels = batch(wheelGeometry(true, lowPower), 20);
  const carWheels = batch(wheelGeometry(false, lowPower), 40);
  const shadows = batch(new THREE.PlaneGeometry().rotateX(-Math.PI / 2), 20, shadowMaterial());
  const vehicles = [];
  // Matched speed within each lane keeps the gaps intact, including across the seam.
  for (const direction of [1, -1]) {
    const start = direction === 1 ? -14 : -7.6;
    const order = direction === 1 ? [0, 2, 1, 3] : [3, 1, 2, 0];
    for (let i = 0; i < 10; i++) {
      const type = order[i % 4];
      vehicles.push({
        body: bodies[type], bike: type < 2, direction,
        x: start + i * LOOP / 10 + Math.sin(i * 3.8) * 1.35,
        z: ROAD_Z + direction * 1.52 + Math.sin(i * 1.9) * 0.12,
        speed: direction === 1 ? 7.2 : -6.4,
      });
    }
  }

  const pose = new THREE.Object3D();
  function place(mesh, x, y, z, facing, spin = 0, length = 1, width = 1) {
    pose.position.set(x, SURFACE + y, z);
    pose.rotation.set(0, facing, spin);
    pose.scale.set(length, 1, width);
    pose.updateMatrix();
    mesh.setMatrixAt(mesh.count++, pose.matrix);
  }
  let time = 0;
  function update(dt) {
    time += dt;
    for (const mesh of batches) mesh.count = 0;
    for (const v of vehicles) {
      const distance = v.speed * time;
      const x = THREE.MathUtils.euclideanModulo(v.x + distance + LOOP / 2, LOOP) - LOOP / 2;
      const facing = v.direction === 1 ? 0 : Math.PI;
      const spin = -Math.abs(distance) / 0.32;
      place(v.body, x, 0, v.z, facing);
      place(shadows, x, 0.009, v.z, 0, 0, v.bike ? 2.65 : 5.3, v.bike ? 0.95 : 2.48);
      for (const end of [-1, 1]) {
        if (v.bike) {
          place(bikeWheels, x + end * 0.71, 0.32, v.z, facing, spin);
        } else {
          const wheelX = x + end * 1.36;
          place(carWheels, wheelX, 0.32, v.z - 0.80, facing, spin);
          place(carWheels, wheelX, 0.32, v.z + 0.80, facing, spin);
        }
      }
    }
    for (const mesh of batches) mesh.instanceMatrix.needsUpdate = true;
  }
  update(0);
  return (dt) => { if (dt > 0) update(dt); };
}
