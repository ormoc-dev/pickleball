import * as THREE from "three";

const TAU = 2 * Math.PI;

// x, z, spread, height. Frame the traffic from the sides; the first row
// across the road is set back far enough for the crowns as well as the trunks.
const SHADE_TREES = [
  [-17.8, -8, 1.12, 1.08], [-21, -1, 1.23, 1.3], [-17.4, 6, 0.92, 0.83],
  [-15.8, 13.5, 1.28, 1.08], [-7.6, 18.2, 1, 1.12], [1, 21, 1.3, 0.96],
  [11, 17.4, 1.15, 1.27], [17, 10, 0.97, 0.94], [22, 2, 1.3, 1.22],
  [18, -8.2, 1.14, 1.1], [24, -10, 0.9, 0.8], [-25, -9, 1.2, 0.94],
  [-25, -28, 1.3, 1.3], [-16.2, -27.5, 1.08, 0.87], [-10.5, -29, 1.2, 1.15],
  [-1.8, -27, 0.92, 0.79], [6, -29, 1.24, 1.1], [15, -27, 0.96, 0.88],
  [20.5, -29, 1.24, 1.24], [28, -27.5, 1.1, 0.9],
];

// x, z, height to crown, lean along x
const PALMS = [
  [-13.4, -11.4, 5.5, 0.9], [13.7, -11, 6, -1.1], [15, -10, 4.2, 0.6],
  [-18, 1.4, 5.4, -0.9], [-14.3, 10.8, 6, 0.7], [-10.5, 17, 4.2, -0.5],
  [5.8, 18.6, 5.8, 1.1], [14.6, 13, 4.5, -0.6],
  [-20, -26.8, 5.3, 0.8], [-6.5, -26.5, 5.8, 1.2], [-7.6, -26, 4.3, -0.7],
  [2, -26.5, 4.8, 0.6], [10, -26.5, 6.3, 1.1], [12, -26, 4.5, -0.7],
  [24, -26.7, 5.4, -0.85],
];

function texture(width, height, draw) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext("2d"));
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

// Paint overlapping sprays from the dark interior to the sunlit tips. The
// irregular transparent perimeter breaks up the silhouette even at a distance.
function leafMap(random) {
  return texture(256, 256, (ctx) => {
    const sprays = [];
    for (let i = 0; i < 105; i++) {
      const a = random() * TAU;
      const r = Math.sqrt(random()) * (78 + 10 * Math.sin(5 * a));
      sprays.push({ x: 128 + r * Math.cos(a), y: 133 + r * Math.sin(a), a });
    }
    sprays.sort((a, b) => b.y - a.y);
    for (const { x, y, a } of sprays) {
      const light = 29 + (x - y) * 0.084 + random() * 9;
      ctx.fillStyle = `hsl(118, 41%, ${light - 11}%)`;
      ctx.beginPath();
      ctx.ellipse(x, y, 24, 19, a, 0, TAU);
      ctx.fill();
      for (let i = 0; i < 22; i++) {
        const angle = i * 2.4 + a;
        const reach = 6 + random() * 21;
        const shine = light + random() * 14 - 8 * Math.sin(angle);
        ctx.save();
        ctx.translate(x + Math.cos(angle) * reach, y + Math.sin(angle) * reach);
        ctx.rotate(angle + 0.35);
        ctx.fillStyle = `hsl(${125 - shine * 0.76}, 51%, ${shine}%)`;
        ctx.beginPath();
        ctx.moveTo(-7, 0);
        ctx.quadraticCurveTo(1, -8, 12, 1);
        ctx.quadraticCurveTo(0, 7, -7, 0);
        ctx.fill();
        ctx.restore();
      }
    }
  });
}

function frondMap(random) {
  return texture(128, 512, (ctx) => {
    ctx.fillStyle = "#b2aa46";
    ctx.beginPath();
    ctx.moveTo(59, 512);
    ctx.lineTo(64, 0);
    ctx.lineTo(69, 512);
    ctx.fill();
    for (const side of [-1, 1]) {
      for (let i = 0; i < 38; i++) {
        const t = i / 38;
        const y = 470 - t * 450;
        const tip = 64 + side * (10 + 51 * Math.sin(Math.PI * Math.pow(t, 0.78))) * (0.76 + random() * 0.24);
        const length = Math.min(y, 32 + random() * 35);
        ctx.fillStyle = `hsl(${86 + random() * 16}, 58%, ${39 + side * 5 + random() * 13}%)`;
        ctx.beginPath();
        ctx.moveTo(64, y + 8);
        ctx.quadraticCurveTo(tip, y - length * 0.45, tip, y - length);
        ctx.quadraticCurveTo(tip - side * 8, y - length * 0.64, 64, y - 11);
        ctx.fill();
      }
    }
  });
}

function barkMap(random) {
  const map = texture(256, 256, (ctx) => {
    ctx.fillStyle = "#977359";
    ctx.fillRect(0, 0, 128, 256);
    ctx.fillStyle = "#b79973";
    ctx.fillRect(128, 0, 128, 256);
    for (let i = 0; i < 600; i++) {
      ctx.fillStyle = i % 2 ? "#46291838" : "#ffedbf29";
      ctx.fillRect(random() * 256, random() * 256, random() * 4, random() * 64);
    }
    for (let y = 0; y < 256; y += 32) {
      ctx.fillStyle = "#55412e99";
      ctx.fillRect(128, y, 128, 5);
      ctx.fillStyle = "#f3dca993";
      ctx.fillRect(128, y + 5, 128, 3);
    }
  });
  map.wrapT = THREE.RepeatWrapping;
  return map;
}

function shadowMap() {
  return texture(64, 64, (ctx) => {
    const shade = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    shade.addColorStop(0, "#0e2521a8");
    shade.addColorStop(0.54, "#10292265");
    shade.addColorStop(1, "#10292200");
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, 64, 64);
  });
}

// One static transform buffer per kind of foliage. Flex the top of each
// spray and the tips of the fronds on the GPU, keeping their bases attached.
function foliage(map, clock) {
  const mat = new THREE.MeshBasicMaterial({ map, side: THREE.DoubleSide, alphaTest: 0.35 });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.treeTime = clock;
    shader.vertexShader = "uniform float treeTime;\n" + shader.vertexShader.replace(
      "#include <begin_vertex>",
      `#include <begin_vertex>
       float phase = dot(instanceMatrix[3].xz, vec2(0.65, 0.41)) + instanceMatrix[3].y;
       float wind = sin(treeTime * 1.55 + phase) + 0.35 * sin(treeTime * 3.1 + phase * 2.7 + uv.x);
       transformed.xy += vec2(0.036, 0.017) * wind * uv.y;`
    );
  };
  return mat;
}

function batch(scene, geometry, material, items) {
  const mesh = new THREE.InstancedMesh(geometry, material, items.length);
  const obj = new THREE.Object3D();
  items.forEach(([x, y, z, sx, sy, sz, rx, ry, rz, color], i) => {
    obj.position.set(x, y, z);
    obj.scale.set(sx, sy, sz);
    obj.rotation.set(rx, ry, rz, "YXZ");
    obj.updateMatrix();
    mesh.setMatrixAt(i, obj.matrix);
    if (color) mesh.setColorAt(i, color);
  });
  scene.add(mesh);
}

// Continuous, tapered rings keep the bark aligned through bends and forks.
function woodGeometry(sides) {
  const positions = [], uvs = [], indices = [];
  function limb(points, palm = false) {
    const start = positions.length / 3;
    points.forEach(([x, y, z, radius], row) => {
      for (let i = 0; i <= sides; i++) {
        const angle = TAU * i / sides;
        positions.push(x + radius * Math.cos(angle), y, z + radius * Math.sin(angle));
        uvs.push((palm ? 0.51 : 0.01) + 0.48 * i / sides, y / 1.6);
        if (row && i < sides) {
          const a = start + (row - 1) * (sides + 1) + i;
          const b = a + sides + 1;
          indices.push(a, b, a + 1, b, b + 1, a + 1);
        }
      }
    });
  }
  function finish() {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  }
  return { limb, finish };
}

function frondGeometry(steps) {
  const geo = new THREE.PlaneGeometry(1, 1, 2, steps);
  const { position, uv } = geo.attributes;
  for (let i = 0; i < position.count; i++) {
    const t = uv.getY(i);
    const x = uv.getX(i) - 0.5;
    const arch = 4 * t * (1 - t);
    position.setXYZ(i, x, arch * (0.39 - Math.abs(x) * 0.25), t);
  }
  return geo;
}

// A broken blue-green ridgeline behind the trees, with gaps for both ends
// of the road. Vertex colors grade into the darker foothills at the base.
function addRidges(scene, random) {
  const positions = [], colors = [], indices = [];
  function ridge(x, z, dx, dz, count) {
    const phase = random() * TAU;
    for (let i = 0; i <= count; i++) {
      const h = 6.4 + 1.9 * Math.sin(i * 0.115 + phase) + Math.sin(i * 0.26) + random() * 0.52;
      const n = positions.length / 3;
      positions.push(x, -0.2, z, x, h, z);
      colors.push(0.035, 0.14, 0.13, 0.105, 0.265, 0.32);
      if (i) indices.push(n - 2, n - 1, n, n, n - 1, n + 1);
      x += dx;
      z += dz;
    }
  }
  ridge(-48, -37, 0.6, 0, 160);
  ridge(-38, 37, 0.5, 0, 152);
  for (const x of [-38, 38]) ridge(x, -15, 0, 0.5, 104);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  scene.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide })));
}

export function createTrees(scene, lowPower) {
  let seed = 1847;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const clock = { value: 0 };
  const wood = woodGeometry(lowPower ? 5 : 7);
  const leaves = [], fronds = [], fruit = [], shade = [];
  const greens = [0x9dceb3, 0xd5e394, 0x9fd7c3, 0xf1efb7, 0xb7e299];

  function shadow(x, z, size) {
    shade.push([x, 0.018, z, size, size * 0.76, 1, -Math.PI / 2, 0, 0]);
  }

  function spray(x, y, z, width, height, angle, tint, light) {
    const color = new THREE.Color(tint).multiplyScalar(light);
    leaves.push([x, y, z, width, height, width, random() * 0.66 - 0.33, angle, random() * 0.44 - 0.22, color]);
  }

  for (const [x, z, spread, height] of SHADE_TREES) {
    const tint = greens[Math.floor(random() * greens.length)];
    const fork = [x + random() * 0.38 - 0.19, 1.85 * height, z + 0.15, 0.19 * spread];
    wood.limb([[x, -0.04, z, 0.43 * spread], [x, 0.46, z, 0.26 * spread], fork,
      [x - 0.23, 3 * height, z, 0.14], [x + 0.12, 4.6 * height, z, 0.04]]);
    const count = lowPower ? 5 : 7;
    const offset = random() * TAU;
    for (let i = 0; i < count; i++) {
      const a = offset + TAU * i / count;
      const dx = Math.cos(a) * spread, dz = Math.sin(a) * spread;
      const reach = 1.2 + random() * 0.64;
      const bx = x + dx * reach, bz = z + dz * reach;
      const by = (3.35 + random() * 0.95) * height;
      const elbow = [x + dx * 0.92, by * 0.76, z + dz * 0.92, 0.084];
      wood.limb([[fork[0], fork[1] - 0.12, fork[2], 0.135], elbow, [bx, by, bz, 0.03]]);
      if (!lowPower) wood.limb([[...elbow.slice(0, 3), 0.06], [bx - dz * 0.48, by + 0.31, bz + dx * 0.48, 0.025]]);
      const light = 0.82 + 0.16 * dx + random() * 0.23;
      spray(bx, by, bz, spread * 3.3, 2.65 * height, Math.PI / 2 - a, tint, light);
      spray(bx, by + 0.3, bz, spread * 2.85, 2.4 * height, -a, tint, light + 0.1);
    }
    for (let i = 0; i < 4; i++) {
      spray(x + random() - 0.5, (4.5 + random() * 0.52) * height, z + random() - 0.5,
        spread * 3.9, height * 2.8, offset + i * 0.82, tint, 1.22);
    }
    shadow(x - spread, z - 0.6, 6.2 * spread);
    shadow(x, z, 2.2 * spread);
  }

  for (const [x, z, h, lean] of PALMS) {
    const cx = x + lean;
    wood.limb([[x, -0.04, z, 0.29], [x, 0.42, z, 0.2], [x + lean * 0.27, h * 0.42, z, 0.14],
      [cx - lean * 0.08, h * 0.8, z, 0.12], [cx, h, z, 0.17]], true);
    const count = lowPower ? 10 : 14;
    for (let i = 0; i < count; i++) {
      const tilt = 0.58 - 1.6 * i / count + random() * 0.16;
      const length = (2.08 + random() * 0.59) * (0.68 + h * 0.055);
      const color = new THREE.Color(i < count / 2 ? 0x81be83 : 0xe2ea91);
      fronds.push([cx, h, z, 1.22, 2.1, length, tilt, i * 2.4 + x, random() * 0.36 - 0.18, color]);
    }
    for (let i = 0; i < 5; i++) {
      fruit.push([cx + 0.21 * Math.sin(i * 2.4), h - 0.13 - random() * 0.22, z + 0.21 * Math.cos(i * 2.4),
        0.15, 0.2, 0.15, 0, i, 0.4, new THREE.Color(i % 2 ? 0xa0923b : 0x809535)]);
    }
    shadow(cx - 0.7, z - 0.6, 4);
    shadow(x, z, 1.65);
  }

  // Low, loose understory clusters leave open grass between groups.
  for (const [x, z] of [...SHADE_TREES, ...PALMS]) {
    const bx = x + (x > 0 ? -1.35 : 1.35);
    for (let i = 0; i < (lowPower ? 3 : 5); i++) {
      const size = 0.85 + random() * 0.85;
      spray(bx + Math.cos(i * 2.4) * 0.62, size * 0.33, z + Math.sin(i * 2.4) * 0.45,
        size * 1.42, size, i * 1.8, i % 2 ? 0xf4ed84 : 0x9ddea6, 1);
    }
    shadow(bx, z, 3.2);
  }

  // More distant vegetation needs only one overlapping spray per tree.
  for (let i = -36; i <= 36; i += 3) {
    for (const side of [-1, 1]) {
      const d = side * (30.5 + random() * 3);
      const h = 4 + random() * 3;
      spray(i, h * 0.34, d, 8, h, 0, 0x7ebbb4, 0.72);
      if (i >= -9) spray(d, h * 0.34, i, 8, h, Math.PI / 2, 0x88c5ad, 0.76);
    }
  }

  scene.add(new THREE.Mesh(wood.finish(), new THREE.MeshLambertMaterial({ map: barkMap(random) })));
  const sprayGeo = new THREE.PlaneGeometry(1, 1, 2, 1);
  sprayGeo.attributes.position.setZ(1, 0.13);
  sprayGeo.attributes.position.setZ(4, 0.13);
  batch(scene, sprayGeo, foliage(leafMap(random), clock), leaves);
  batch(scene, frondGeometry(lowPower ? 4 : 6), foliage(frondMap(random), clock), fronds);
  batch(scene, new THREE.IcosahedronGeometry(1), new THREE.MeshLambertMaterial(), fruit);
  batch(scene, new THREE.PlaneGeometry(), new THREE.MeshBasicMaterial({
    map: shadowMap(), transparent: true, depthWrite: false, opacity: 0.72,
  }), shade);
  addRidges(scene, random);
  return (dt) => { clock.value += dt; };
}
