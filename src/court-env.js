import * as THREE from "three";
import { mergeSimple } from "./mesh-merge.js";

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
  worn.userData.parkGround = true;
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
  dirt.userData.parkGround = true;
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
  meshA.userData.parkGround = true;
  scene.add(meshA);
}

function blockedGround(x, z, courtW, halfL) {
  if (z <= -15.5 && z >= -22.6) return true;
  if (Math.abs(x) < courtW / 2 + 2.8 && Math.abs(z) < halfL + 2.8) return true;
  const r = Math.hypot(x, z);
  if (r > 11.2 && r < 13.5) return true;
  if (Math.abs(x) > 6.6 && Math.abs(x) < 10.6 && Math.abs(z) < 8.4) return true;
  if (Math.abs(z) > 9.6 && Math.abs(z) < 12.0 && Math.abs(x) < 7.2) return true;
  return false;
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
