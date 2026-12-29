import * as THREE from 'three';

const TAU = Math.PI * 2;
const WHITE = 0xfaf8f2;
const INK = 0x182334;
const SKIN = [0xffd4b5, 0xeeb389, 0xc8875d, 0x955636, 0x603522];
const HAIR = [0x201b22, 0x673522, 0xcf9044, 0xc2c3ca];
const mix = (a, b, t) => new THREE.Color(a).lerp(new THREE.Color(b), t);
const power = (x, p) => Math.sign(x) * Math.abs(x) ** p;

// Model in millimetres. Each rigid part becomes one indexed, vertex-coloured mesh.
class Part {
  positions = [];
  colors = [];
  indices = [];

  grid(color, columns, rows, point, loop = false, caps = false, reverse = false) {
    const start = this.positions.length / 3;
    const tint = new THREE.Color();
    const width = loop ? columns : columns + 1;
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < width; i++) {
        const u = i / columns;
        this.positions.push(...point(u, j));
        tint.set(typeof color === 'function' ? color(u, j) : color);
        this.colors.push(tint.r, tint.g, tint.b);
        if (!j || i === columns) continue;
        const a = start + (j - 1) * width + i;
        const b = start + (j - 1) * width + (i + 1) % width;
        if (reverse) this.indices.push(a, a + width, b, b, a + width, b + width);
        else this.indices.push(a, b, a + width, b, b + width, a + width);
      }
    }
    if (!caps) return;
    // Split the end rings so flat caps don't pull the side normals inward.
    for (const end of [0, rows - 1]) {
      const offset = (start + end * width) * 3;
      const k = this.positions.length / 3;
      this.positions.push(...this.positions.slice(offset, offset + width * 3));
      this.colors.push(...this.colors.slice(offset, offset + width * 3));
      for (let i = 1; i < width - 1; i++) {
        if (end) this.indices.push(k, k + i, k + i + 1);
        else this.indices.push(k, k + i + 1, k + i);
      }
    }
  }

  // Horizontal sections, bottom to top: [height, half width, half depth, z, x].
  loft(color, sections, sides = 12, exponent = 1) {
    this.grid(color, sides, sections.length, (u, j) => {
      const [y, w, d, z = 0, x = 0] = sections[j];
      return [x + w * power(Math.sin(TAU * u), exponent), y, z + d * power(Math.cos(TAU * u), exponent)];
    }, true, true);
  }

  oval(color, x, y, z, w, h, d, sides = 10) {
    this.loft(color, [-1.47, -0.92, -0.46, 0, 0.46, 0.92, 1.47].map(a =>
      [y + h * Math.sin(a), w * Math.cos(a), d * Math.cos(a), z, x]), sides);
  }

  // Transport a cross-section along a tapered path of [x, y, z, radius] points.
  stroke(color, path, sides = 7) {
    const points = path.map(p => new THREE.Vector3(...p));
    const axis = new THREE.Vector3();
    const normal = new THREE.Vector3(0, 0, 1);
    const across = new THREE.Vector3();
    const v = new THREE.Vector3();
    this.grid(color, sides, points.length, (u, j) => {
      if (!u) {
        axis.subVectors(points[Math.min(j + 1, points.length - 1)], points[Math.max(0, j - 1)]).normalize();
        if (Math.abs(axis.dot(normal)) > 0.98) normal.set(0, 1, 0);
        across.crossVectors(axis, normal).normalize();
        normal.crossVectors(across, axis);
      }
      const r = path[j][3];
      return v.copy(points[j]).addScaledVector(normal, r * Math.cos(TAU * u))
        .addScaledVector(across, r * Math.sin(TAU * u)).toArray();
    }, true, true);
  }

  attach(joint, material) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3));
    geometry.scale(0.001, 0.001, 0.001);
    geometry.setIndex(this.indices);
    geometry.computeVertexNormals();
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = mesh.receiveShadow = true;
    joint.add(mesh);
    return mesh;
  }
}

function sectionAt(sections, y) {
  const i = sections.findIndex(row => row[0] >= y);
  if (i <= 0) return i === 0 ? sections[0] : sections.at(-1);
  const a = sections[i - 1], b = sections[i];
  const t = (y - a[0]) / (b[0] - a[0]);
  return b.map((value, k) => THREE.MathUtils.lerp(a[k], value, t));
}

function face(part, look) {
  const { female, face, skin, hairColor } = look;
  const jaw = [84, 101, 96][face] - (female ? 6 : 0);
  const cheek = [114, 118, 124][face] - (female ? 3 : 0);
  const chin = [40, 53, 47][face] - (female ? 5 : 0);
  const skull = [
    [0, 19, 25, 76], [6, chin, 42, 67], [20, jaw * 0.78, 68, 47],
    [43, jaw, 91, 29], [72, (cheek + jaw) / 2, 112, 10],
    [106, cheek, 127, 0], [124, cheek, 131, -4], [146, cheek - 3, 129, -7],
    [168, cheek - 2, 134, -7], [200, cheek - 1, 131, -7], [231, cheek - 6, 122, -9],
    [260, cheek - 19, 104, -11], [283, cheek - 40, 80, -12], [300, 46, 52, -12], [308, 9, 11, -12],
  ];
  const shadow = mix(skin, 0x521d18, 0.35);
  const blush = mix(skin, 0xb83930, 0.18);
  part.loft((u, j) => {
    if (j < 2) return shadow;
    if (j === 5 && Math.cos(TAU * u) > 0.5 && Math.abs(Math.sin(TAU * u)) > 0.32) return blush;
    return skin;
  }, skull, 32, 0.87);

  // Fit the expression to each face's actual curvature rather than a flat decal.
  function front(x, y) {
    const [, w, d, z] = sectionAt(skull, y);
    return z + d * Math.max(0, 1 - Math.abs(x / w) ** (2 / 0.87)) ** (0.87 / 2);
  }
  const brow = mix(hairColor, 0x251813, 0.64);
  const lid = 0x321e20;
  for (const s of [-1, 1]) {
    part.oval(skin, s * cheek, 122, -8, 20, 33, 21);
    part.oval(shadow, s * (cheek + 5), 123, 4, 11, 21, 10, 8);
    part.oval(skin, s * (cheek + 1), 114, 10, 8, 11, 7, 8);
    if (female) part.oval(0xffdd90, s * (cheek + 3), 98, 9, 5, 5, 5, 7);

    const cx = s * cheek * 0.433;
    const cy = 141;
    const half = female ? 29 : 27;
    const eyeZ = (x, y) => front(x, y) + 3 + 4 * (1 - ((x - cx) / half) ** 2);
    const eyeEdge = (t, upper) => cy + s * t * 2.7 + (upper ? 12 : -9) * (1 - t * t);
    part.grid(0xfff8eb, 10, 3, (u, j) => {
      const t = (u - 0.5) * 1.98;
      const x = cx + t * half;
      const y = THREE.MathUtils.lerp(eyeEdge(t, false), eyeEdge(t, true), j / 2);
      return [x, y, eyeZ(x, y)];
    });
    const irisX = cx - s * 1.5;
    const irisZ = eyeZ(irisX, cy);
    part.oval(0x332324, irisX, cy + 1, irisZ, 11.2, 11, 5.4, 12);
    part.oval(0x100f17, irisX, cy + 2, irisZ + 3.7, 7.3, 8.2, 3.8);
    part.oval(0xffffff, irisX - 3, cy + 5, irisZ + 7, 2.9, 2.9, 1.7, 7);
    part.stroke(lid, [-1, -0.65, -0.25, 0.25, 0.65, 1, 1.14].map(t => {
      const x = cx + s * half * t;
      const y = eyeEdge(s * Math.min(1, t), true) + (t > 1 ? 2 : 0);
      return [x, y, eyeZ(x, y) + 0.7, t > 1 ? 0.4 : (female ? 2.9 : 2.1) + t];
    }));
    part.stroke(brow, [[21, 166, 3], [30, 168, 6], [52, 174, 6.5], [68, 175, 5], [86, 168, 1]].map(([x, y, r]) =>
      [s * x, y + (female ? 3 : 0), front(x, y) + 2, r * (female ? 0.8 : 1)]));
  }

  const nose = female ? 0.89 : 1;
  part.loft(skin, [[82, 6, 9, 127], [88, 15 * nose, 14, 133],
    [95, 16 * nose, 18 * nose, 134], [105, 13 * nose, 16, 131],
    [129, 10, 10, 124], [158, 15, 6, 120]]);
  for (const s of [-1, 1]) {
    part.oval(skin, s * 13 * nose, 90, 127, 9, 7, 11);
    part.oval(shadow, s * 12 * nose, 86, 135, 5, 2, 3, 7);
  }
  const lips = mix(skin, 0x992f36, female ? 0.56 : 0.31);
  const smile = t => 51 + 7 * t * t + t * 1.5;
  part.grid(lips, 14, 4, (u, j) => {
    const t = (u - 0.5) * 1.99, x = 39 * t;
    const y = smile(t) + [-8, -3, 2, 7 - 3 * Math.exp(-t * t * 48)][j] * (1 - t * t);
    return [x, y, front(x, y) + [1, 6, 5, 1][j] * (1 - t * t) + 1];
  });
  part.stroke(0x562324, [-1, -0.75, -0.45, 0, 0.45, 0.75, 1].map(t =>
    [39 * t, smile(t), front(39 * t, smile(t)) + 2 + 5 * (1 - t * t), 1.7 - 0.6 * t * t]));
  hair(part, look, skull);
}

function hair(part, look, skull) {
  const { hair: style, hairColor: base, accent } = look;
  const waves = style === 1;
  const shine = mix(base, 0xffddbb, 0.065);
  const shade = mix(base, 0x100e18, 0.32);
  const height = waves ? 27 : style === 0 ? 16 : 10;
  // The hairline dips around the temples and wraps down to the nape.
  function scalp(a, t) {
    const c = Math.cos(a), s = Math.sin(a);
    const line = 137 + 82 * c - 18 * Math.exp(-(((c - 0.27) * 9) ** 2)) + 5 * Math.sin(4 * a);
    const y = THREE.MathUtils.lerp(line, 308, t);
    const [, w, d, z] = sectionAt(skull, y);
    const ridge = Math.sin(a * (waves ? 11 : 17) + t * 3);
    const r = 6 + Math.sin(t * Math.PI) * (height * 0.54 + ridge * (waves ? 6 : 2));
    return [(w + r) * power(s, 0.87), y + height * t * t, z + (d + r) * power(c, 0.87)];
  }
  part.grid((u, j) => j < 2 ? shade : mix(base, shine, 0.5 + 0.5 * Math.sin(TAU * u * 17 + j * 0.22)),
    40, 16, (u, j) => {
      const p = scalp(TAU * u, Math.max(0, j - 1) / 14);
      return j ? p : [p[0] * 0.86, p[1], p[2] * 0.86];
    }, true, true);
  if (style < 2) {
    // Swept, overlapping locks: short fade or longer wavy fringe.
    for (let i = -4; i <= 4; i++) {
      const a = i * 0.245;
      const radius = waves ? 26 : 17;
      const path = [0.93, 0.74, 0.5, 0.25, 0.04, 0].map((t, j) => {
        const angle = a + (t - 0.5) * 0.58 + (waves ? 0.15 * Math.sin(t * TAU) : 0);
        const [x, y, z] = scalp(angle, t);
        return [x, y - (j === 5 ? (waves ? 21 : 7) : 0), z - (j === 5 ? 5 : 0),
          [0.25, 0.64, 0.86, 1, 0.72, 0.09][j] * radius];
      });
      part.stroke(i % 3 === 0 ? shine : base, path, 9);
    }
    if (waves) {
      for (let i = 0; i <= 12; i++) {
        const a = 1.18 + i * 0.32;
        part.stroke(i % 3 === 0 ? shade : base, [0.79, 0.59, 0.38, 0.17, 0].map((t, j) =>
          [...scalp(a + 0.09 * Math.sin(j * 1.8), t), [11, 20, 25, 22, 6][j]]), 8);
      }
    }
    return;
  }
  if (style === 2) {
    part.stroke(base, [[0, 209, -106, 43], [0, 229, -170, 42], [9, 219, -215, 49],
      [21, 183, -248, 55], [32, 113, -262, 48], [39, 44, -253, 36], [35, -25, -267, 19], [22, -56, -288, 3]], 14);
    part.stroke(accent, [[0, 225, -154, 47], [2, 228, -177, 47]], 14);
    part.stroke(shine, [[27, 231, -178, 5], [46, 207, -209, 13], [64, 162, -225, 11],
      [74, 102, -242, 9], [64, 48, -244, 5], [49, -9, -263, 1]]);
  } else {
    part.oval(accent, 0, 264, -111, 66, 44, 49, 14);
    part.oval(base, 0, 285, -152, 80, 68, 69, 16);
    for (let i = -2; i <= 2; i++) {
      part.stroke(i % 2 ? base : shine, [-1.2, -0.65, 0, 0.65, 1.2].map(a => {
        const r = 61 - 5 * i * i;
        return [i * 27 + a * 9, 285 + r * Math.sin(a), -152 - r * Math.cos(a), 12];
      }));
    }
  }
}

// Panel edges follow the same sections as the garment, including its taper.
function panel(part, color, sections, angle, widths, lift = 3) {
  part.grid(color, 4, sections.length, (u, j) => {
    const [y, w, d, z = 0, x = 0] = sections[j];
    const a = angle + (u - 0.5) * widths[j];
    return [x + (w + lift) * Math.sin(a), y, z + (d + lift) * Math.cos(a)];
  });
}

function torso(part, pelvis, look) {
  const { female, top, jersey, shorts, accent, skin } = look;
  const tank = top === 2;
  const neck = female ? 61 : 69;
  const hips = female ? 224 : 212;
  const waist = female ? 158 : 177;
  const shoulder = (female ? 215 : 243) - (tank ? 31 : 0);
  part.loft(skin, [[1550, 105, 94, -4], [1625, neck + 7, 77, -5],
    [1670, neck, 70, -4], [1760, neck + 6, 75, 4]], 16);
  const shirt = [
    [1086, waist + 19, 128, -4], [1107, waist + 22, 130, -4], [1123, waist + 17, 125, -3],
    [1150, waist + 20, 127, -3], [1225, waist, 116, -2], [1310, waist + 10, 124, 0],
    [1400, female ? 190 : 217, female ? 149 : 136, female ? 14 : 4],
    [1460, female ? 199 : 232, female ? 148 : 142, female ? 12 : 3],
    [1525, shoulder, 125, -4], [1580, shoulder - 12, 101, -7],
    [1600, shoulder - 46, 94, -8], [1624, neck + 26, 82, -5],
  ];
  part.loft(jersey, shirt, 24);
  const trim = mix(jersey, INK, 0.33);
  for (const s of [-1, 1]) {
    panel(part, trim, shirt.slice(0, 9), s * Math.PI / 2, [0.42, 0.44, 0.45, 0.45, 0.5, 0.63, 0.94, 1.1, 1.2]);
    panel(part, accent, shirt.slice(0, 9), s * 1.28, [0.04, 0.04, 0.04, 0.04, 0.06, 0.1, 0.16, 0.19, 0.04], 5);
    panel(part, accent, shirt.slice(0, 9), s * 1.92, [0.03, 0.03, 0.03, 0.03, 0.06, 0.12, 0.19, 0.23, 0.04], 5);
  }
  // A pair of slanted court marks on the chest and between the shoulder blades.
  for (const back of [false, true]) {
    for (const offset of [-11, 11]) {
      part.grid(accent, 3, 3, (u, j) => {
        const y = (back ? 1480 : 1460) + j * 18;
        const [, w, d, z] = sectionAt(shirt, y);
        const x = (back ? 0 : 93) + offset + (u - 0.5) * 14 + 10 * (j - 1);
        return [x, y, z + (back ? -1 : 1) * (d * Math.sqrt(1 - (x / w) ** 2) + 3)];
      }, false, false, back);
    }
  }
  const collar = top === 1 ? trim : accent;
  part.loft(collar, [[1613, neck + 35, 90, -6], [1628, neck + 29, 87, -5],
    [top === 1 ? 1660 : 1633, neck + 11, 80, -5]], 20);
  if (top === 1) {
    for (const s of [-1, 1]) {
      part.grid(collar, 2, 3, (u, j) => {
        const x = [67 + 4 * u, 17 + 87 * u, 8 + 65 * u][j];
        return [s * x, [1565, 1612, 1654][j], [106, 100 - 40 * u, 83 - 20 * u][j]];
      }, false, false, s < 0);
    }
    part.stroke(trim, [[0, 1619, 86, 12], [0, 1575, 95, 12], [0, 1520, 122, 11]]);
    for (const [y, z] of [[1587, 105], [1548, 120]]) part.oval(WHITE, 0, y, z, 5, 5, 3, 7);
  }

  pelvis.loft(shorts, [[895, 136, 99, -10], [931, hips - 12, 135, -9],
    [999, hips, 151, -12], [1053, hips - 12, 144, -8], [1100, waist + 21, 132, -5]], 20);
  pelvis.loft(mix(shorts, INK, 0.25), [[1066, waist + 32, 143, -6],
    [1096, waist + 26, 137, -5], [1104, waist + 22, 133, -5]], 20);
}

function skort(part, { female, accent, shorts }) {
  const skirt = [[836, 280, 226], [844, 281, 225], [864, 276, 218], [954, 250, 183], [1070, female ? 192 : 211, 145]];
  part.grid((u, j) => j === 1 ? accent : shorts, 48, skirt.length, (u, j) => {
    const [y, w, d] = skirt[j];
    const pleat = Math.cos(24 * TAU * u) * (4 - j) * 1.6;
    return [(w + pleat) * power(Math.sin(TAU * u), 0.84), y, (d + pleat) * power(Math.cos(TAU * u), 0.84) - 5];
  }, true);
}

// Four small relative folds lift the front/back hem over either moving thigh.
// Only the weights change at render time, including in the shadow pass.
function fitSkort(mesh, first, left, right) {
  const geometry = mesh.geometry;
  const p = geometry.attributes.position;
  geometry.morphTargetsRelative = true;
  geometry.morphAttributes.position = [];
  for (const side of [-1, 1]) {
    for (const front of [1, -1]) {
      const fold = new THREE.BufferAttribute(new Float32Array(p.count * 3), 3);
      for (let i = first; i < p.count; i++) {
        const x = side * p.getX(i), z = front * p.getZ(i);
        const weight = THREE.MathUtils.smoothstep(x, -0.08, 0.08) * THREE.MathUtils.smoothstep(z, 0, 0.15);
        const drop = Math.max(0, (1.07 - p.getY(i)) / 0.234);
        fold.setXYZ(i, 0, 0.078 * weight * drop, front * 0.128 * weight * Math.sqrt(drop));
      }
      geometry.morphAttributes.position.push(fold);
    }
  }
  mesh.updateMorphTargets();
  mesh.onBeforeRender = mesh.onBeforeShadow = () => {
    const weights = mesh.morphTargetInfluences;
    const l = left.rotation.x / 0.85, r = right.rotation.x / 0.85;
    weights[0] = THREE.MathUtils.clamp(-l, 0, 1);
    weights[1] = THREE.MathUtils.clamp(l, 0, 1);
    weights[2] = THREE.MathUtils.clamp(-r, 0, 1);
    weights[3] = THREE.MathUtils.clamp(r, 0, 1);
  };
}

function arm(upper, lower, look, s) {
  const { female, top, skin, jersey, accent } = look;
  const size = female ? 0.88 : 1;
  const muscle = [
    [-401, 19, 22, 0, 14], [-378, 49, 52, 0, 14], [-342, 60, 61, 0, 14],
    [-278, 61, 68, 1, 13], [-213, 72, 83, 5, 10], [-154, 76, 85, 5, 8],
    [-75, 83, 91, 0, 5], [-10, 92, 104, 0, 0], [36, 77, 85, 0, -9],
    [66, 48, 53, 0, -25], [76, 16, 20, 0, -31],
  ].map(([y, w, d, z, x]) => [y, w * size, d * size, z, x * s]);
  upper.loft(skin, top === 2 ? muscle : muscle.slice(0, 6));
  if (top !== 2) {
    const sleeve = [[-202, 86, 97, 10], [-190, 87, 98, 10], [-173, 89, 99, 10],
      [-102, 92, 106, 6], [-22, 102, 115, 0], [28, 93, 103, -5],
      [62, 67, 77, -19], [78, 32, 40, -35], [82, 9, 14, -42]]
      .map(([y, w, d, x]) => [y, w * size, d * size, 0, x * s]);
    upper.loft(jersey, sleeve, 16);
    upper.loft(accent, [[-201, 89 * size, 100 * size, 0, 10 * s], [-186, 90 * size, 101 * size, 0, 10 * s]], 16);
    panel(upper, accent, sleeve.slice(3, 8), s * 1.57, [0.02, 0.21, 0.28, 0.33, 0.1]);
  }
  lower.loft(skin, [[-313, 43, 43, 3], [-273, 41, 42, 0], [-220, 46, 47, 0],
    [-151, 57, 59, 3], [-87, 68, 70, 4], [-35, 65, 67, 1],
    [0, 58, 60, 0], [38, 38, 44, 0], [52, 14, 17, 0]]
    .map(([y, w, d, z]) => [y, w * size, d * size, z]));
  if (s > 0) {
    lower.loft(accent, [[-277, 48, 50], [-270, 51, 53], [-214, 54, 56], [-211, 51, 53]]);
    lower.loft(jersey, [[-235, 54, 56], [-224, 55, 57]]);
    lower.oval(skin, 6, -338, 15, 48, 69, 54);
    for (let i = 0; i < 4; i++) {
      const y = -305 - i * 23;
      lower.stroke(skin, [[20, y, 34, 14], [0, y, 59, 14], [-26, y, 53, 13], [-33, y, 25, 10]]);
    }
    lower.stroke(skin, [[-23, -298, 0, 22], [-40, -309, 14, 18], [-40, -328, 41, 14], [-34, -342, 48, 7]]);
    paddle(lower, look);
  } else {
    lower.oval(skin, -2, -333, 7, 36, 63, 51);
    for (let i = 0; i < 4; i++) {
      const z = 38 - 20 * i;
      const y = [-432, -446, -440, -424][i];
      lower.stroke(skin, [[-6, -356, z, 14], [-3, -390, z, 13], [8, y + 11, z, 10], [17, y, z, 6]]);
    }
    lower.stroke(skin, [[5, -308, 32, 23], [22, -331, 52, 17], [29, -357, 61, 13], [29, -368, 59, 7]]);
  }
}

function paddle(part, { accent, jersey, paddleFace, paddleAccent }) {
  const trim = paddleAccent ?? accent;
  const face = paddleFace ?? INK;
  part.loft(INK, [[-474, 24, 24, 30], [-435, 21, 21, 30], [-298, 20, 20, 30], [-288, 25, 25, 30]]);
  part.loft(trim, [[-457, 25, 25, 30], [-443, 24, 24, 30]]);
  // Rounded, bevelled edge guard around a graphite face. Cant the blade in the grip.
  const outline = [[-781, 65], [-778, 94], [-768, 108], [-745, 117], [-707, 119],
    [-553, 117], [-524, 106], [-502, 78], [-475, 36], [-458, 25]];
  function blade(x, y, z) {
    return [0.8 * x + 0.6 * z, y, 30 - 0.6 * x + 0.8 * z];
  }
  part.grid(face, 12, outline.length, (u, j) => {
    const [y, w] = outline[j];
    return blade(w * power(Math.sin(TAU * u), 0.32), y, 14 * power(Math.cos(TAU * u), 0.32));
  }, true, true);
  for (const s of [-1, 1]) {
    part.grid((u, j) => j === 0 || j === 8 ? trim : mix(face, jersey, 0.24), 4, 9, (u, j) => {
      const [y, w] = outline[j];
      return blade((u * 2 - 1) * (w - 8), y + (j === 0 ? 5 : 0), 14.5 * s);
    }, false, false, s < 0);
    for (const y of [-697, -644]) {
      part.grid(trim, 2, 2, (u, j) =>
        blade((u - 0.5) * 162, y + Math.abs(u - 0.5) * 82 + j * 26, 15 * s), false, false, s < 0);
    }
  }
}

function leg(thigh, shin, look, s) {
  const { bottom, female, skin, shorts, accent } = look;
  const leggings = bottom === 2;
  const legColor = leggings ? shorts : skin;
  const w = female ? 109 : 105;
  const quad = [
    [-526, 23, 29, 3], [-504, 57, 63, 3], [-460, 73, 77, 4], [-407, 76, 84, 4],
    [-337, 86, 98, 6], [-253, 97, 110, 4], [-158, w, 122, 0], [-58, w, 132, -4],
    [0, w - 6, 126, -6], [55, 67, 81, -7], [80, 19, 21, -6],
  ];
  thigh.loft(legColor, leggings ? quad : quad.slice(0, 7), 16);
  if (leggings) {
    panel(thigh, mix(shorts, INK, 0.33), quad.slice(2, 9), s * 1.57, [0.02, 0.31, 0.64, 0.8, 0.72, 0.46, 0.12]);
    panel(thigh, accent, quad.slice(3, 9), s * 1.37, [0.02, 0.11, 0.15, 0.16, 0.15, 0.02], 5);
  } else {
    const hem = bottom === 1 ? -198 : -270;
    const width = bottom === 1 ? w + 2 : w + 8;
    const cloth = [[hem, width, 128, 1], [hem + 18, width, 129, 1],
      [hem + 48, width - 1, 130, 1], [-100, w + 6, 138, -3], [-16, w + 5, 136, -6],
      [43, w - 10, 111, -6], [76, 53, 71, -6]];
    thigh.loft(shorts, cloth, 16);
    if (bottom === 0) {
      panel(thigh, accent, cloth.slice(0, 6), s * 1.57, [0.54, 0.51, 0.42, 0.21, 0.13, 0.03]);
      thigh.loft(accent, [[hem + 6, width + 2, 131, 1], [hem + 15, width + 2, 132, 1]], 16);
    }
  }
  const calf = [[-425, 46, 50, -7], [-362, 48, 51, -9], [-301, 54, 59, -12],
    [-221, 69, 77, -17], [-155, 78, 86, -18], [-112, 78, 83, -14],
    [-50, 68, 70, -3], [0, 70, 75, 4], [43, 51, 53, 4], [65, 15, 19, 4]];
  shin.loft(legColor, calf, 14);
  if (leggings) panel(shin, accent, calf.slice(1, 6), s * 1.57, [0.04, 0.24, 0.22, 0.13, 0.03]);
  const cuff = leggings ? -358 : -276;
  const radius = leggings ? 54 : 63;
  shin.loft(WHITE, [[-449, 51, 57, -9], [-396, 52, 56, -9],
    [cuff - 9, radius, radius + 6, -12], [cuff, radius - 1, radius + 4, -12]]);
  shin.loft(accent, [[cuff - 31, radius + 1, radius + 7, -12], [cuff - 17, radius + 2, radius + 8, -12]]);
}

function shoe(part, { jersey, accent }, s) {
  // The toe box widens and turns outward past the arch.
  const sole = [[-540, 70, 146, 56], [-534, 74, 153, 56], [-522, 75, 156, 56]];
  const foam = [[-522, 76, 157, 56], [-507, 77, 159, 56], [-489, 75, 155, 55]];
  const upper = [[-491, 73, 151, 55], [-473, 72, 148, 54], [-454, 67, 133, 44],
    [-435, 65, 106, 22], [-409, 63, 82, 4], [-395, 60, 73, -1]];
  function surface(rows, color) {
    part.grid(color, 20, rows.length, (u, j) => {
      const [y, w, d, center] = rows[j];
      const z = center + d * power(Math.cos(TAU * u), 0.74);
      const x = w * power(Math.sin(TAU * u), 0.74) * (1 + (z - 50) * 0.00075);
      return [x + s * Math.max(z, 0) * 0.09, y, z];
    }, true, true);
  }
  surface(sole, INK);
  surface(foam, 0xe1e4e8);
  surface(upper, WHITE);
  part.loft(jersey, [[-416, 66, 87, 4], [-397, 64, 78, -1], [-391, 61, 71, -3]], 16);
  for (const side of [-1, 1]) {
    part.stroke(jersey, [[61 * side, -429, -30, 5], [68 * side, -453, 8, 12],
      [75 * side + 4 * s, -472, 43, 12], [71 * side + 12 * s, -477, 122, 3]]);
    part.stroke(accent, [[65 * side, -469, -31, 4], [70 * side, -473, -5, 8],
      [74 * side + 4 * s, -481, 50, 3]]);
  }
  for (let i = 0; i < 4; i++) {
    const y = -411 - i * 11, z = 85 + i * 19;
    part.stroke(0xd3d9dd, [[-38 + s * 8, y - 6, z - 5, 4], [s * 9, y + 3, z + 6, 4],
      [38 + s * 8, y - 6, z + 5, 4]], 6);
  }
}

function joint(parent, x, y) {
  const pivot = new THREE.Group();
  pivot.position.set(x / 1000, y / 1000, 0);
  parent.add(pivot);
  return pivot;
}

export function createAthlete(look) {
  const female = look.gender === 'female';
  const colors = { ...look, female, skin: SKIN[look.skin], hairColor: HAIR[look.hairColor] };
  const material = new THREE.MeshLambertMaterial({ vertexColors: true });
  const owned = [];
  const group = new THREE.Group();
  // Pivot at the waistband so a swing doesn't tip the feet off the court.
  const spine = joint(group, 0, 1090);
  const head = joint(spine, 0, 585);
  const body = new Part(), pelvis = new Part(), features = new Part();
  torso(body, pelvis, colors);
  const firstHemVertex = pelvis.positions.length / 3;
  if (look.bottom === 1) skort(pelvis, colors);
  face(features, colors);
  const bodyMesh = body.attach(spine, material);
  bodyMesh.position.y = -spine.position.y;
  const pelvisMesh = pelvis.attach(group, material);
  owned.push(bodyMesh, pelvisMesh, features.attach(head, material));

  function side(s) {
    const shoulder = joint(spine, s * (female ? 217 : 242), 440);
    const elbow = joint(shoulder, s * 14, -342);
    const hip = joint(group, s * (female ? 113 : 109), 1000);
    const knee = joint(hip, 0, -460);
    const ankle = joint(knee, 0, -420);
    shoulder.rotation.z = s * (s > 0 ? 0.26 : 0.12);
    const upper = new Part(), lower = new Part(), thigh = new Part(), shin = new Part();
    arm(upper, lower, colors, s);
    leg(thigh, shin, colors, s);
    const foot = new Part();
    shoe(foot, colors, s);
    const sneaker = foot.attach(ankle, material);
    sneaker.position.y = -ankle.position.y;
    owned.push(upper.attach(shoulder, material), lower.attach(elbow, material),
      thigh.attach(hip, material), shin.attach(knee, material), sneaker);
    return { shoulder, elbow, hip, knee, ankle };
  }
  const left = side(-1), right = side(1);
  if (look.bottom === 1) fitSkort(pelvisMesh, firstHemVertex, left.hip, right.hip);
  return {
    group, head, spine, left, right,
    pose: { landing: 0, airborne: false, speed: 0 },
    dispose() {
      // Leave caller-owned attachments (e.g. nameplates) untouched.
      if (!owned.length) return;
      group.removeFromParent();
      for (const mesh of owned) mesh.geometry.dispose();
      owned.length = 0;
      material.dispose();
    },
  };
}
