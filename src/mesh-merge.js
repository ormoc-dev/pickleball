import * as THREE from "three";

const dummy = new THREE.Object3D();
const tint = new THREE.Color();

function preparedGeometry(geometry, color) {
  const geo = geometry.index ? geometry.toNonIndexed() : geometry.clone();
  if (!geo.attributes.normal) geo.computeVertexNormals();
  if (color != null) {
    const count = geo.attributes.position.count;
    const colors = new Float32Array(count * 3);
    tint.set(color);
    for (let i = 0; i < count; i += 1) {
      colors[i * 3] = tint.r;
      colors[i * 3 + 1] = tint.g;
      colors[i * 3 + 2] = tint.b;
    }
    geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  }
  return geo;
}

function applyPartTransform(geo, part) {
  dummy.position.set(part.x || 0, part.y || 0, part.z || 0);
  dummy.rotation.set(part.rx || 0, part.ry || 0, part.rz || 0);
  dummy.scale.set(part.sx ?? 1, part.sy ?? 1, part.sz ?? 1);
  dummy.updateMatrix();
  geo.applyMatrix4(dummy.matrix);
}

export function mergeColored(parts) {
  const prepared = [];
  let vertCount = 0;
  for (const part of parts) {
    const geo = preparedGeometry(part.geometry, part.color);
    applyPartTransform(geo, part);
    prepared.push(geo);
    vertCount += geo.attributes.position.count;
  }

  const position = new Float32Array(vertCount * 3);
  const normal = new Float32Array(vertCount * 3);
  const color = new Float32Array(vertCount * 3);
  let offset = 0;
  for (const geo of prepared) {
    position.set(geo.attributes.position.array, offset * 3);
    normal.set(geo.attributes.normal.array, offset * 3);
    color.set(geo.attributes.color.array, offset * 3);
    offset += geo.attributes.position.count;
    geo.dispose();
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute("position", new THREE.BufferAttribute(position, 3));
  merged.setAttribute("normal", new THREE.BufferAttribute(normal, 3));
  merged.setAttribute("color", new THREE.BufferAttribute(color, 3));
  merged.computeBoundingSphere();
  return merged;
}

export function mergeSimple(parts) {
  const prepared = [];
  let vertCount = 0;
  let hasUv = false;
  for (const part of parts) {
    const geo = preparedGeometry(part.geometry, null);
    applyPartTransform(geo, part);
    if (geo.attributes.uv) hasUv = true;
    prepared.push(geo);
    vertCount += geo.attributes.position.count;
  }

  const position = new Float32Array(vertCount * 3);
  const normal = new Float32Array(vertCount * 3);
  const uv = hasUv ? new Float32Array(vertCount * 2) : null;
  let offset = 0;
  for (const geo of prepared) {
    position.set(geo.attributes.position.array, offset * 3);
    normal.set(geo.attributes.normal.array, offset * 3);
    if (uv && geo.attributes.uv) uv.set(geo.attributes.uv.array, offset * 2);
    offset += geo.attributes.position.count;
    geo.dispose();
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute("position", new THREE.BufferAttribute(position, 3));
  merged.setAttribute("normal", new THREE.BufferAttribute(normal, 3));
  if (uv) merged.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  merged.computeBoundingSphere();
  return merged;
}

export function mergeObjectMeshes(root) {
  root.updateMatrixWorld(true);
  const invRoot = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const local = new THREE.Matrix4();
  const prepared = [];
  let vertCount = 0;

  root.traverse((child) => {
    if (!child.isMesh || !child.geometry) return;
    const source = child.geometry;
    const geo = source.index ? source.toNonIndexed() : source.clone();
    if (!geo.attributes.normal) geo.computeVertexNormals();
    const count = geo.attributes.position.count;
    if (!geo.attributes.color) {
      const colors = new Float32Array(count * 3);
      const matColor = child.material && child.material.color ? child.material.color : tint.set(0xffffff);
      for (let i = 0; i < count; i += 1) {
        colors[i * 3] = matColor.r;
        colors[i * 3 + 1] = matColor.g;
        colors[i * 3 + 2] = matColor.b;
      }
      geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    }
    local.multiplyMatrices(invRoot, child.matrixWorld);
    geo.applyMatrix4(local);
    prepared.push(geo);
    vertCount += count;
  });

  const position = new Float32Array(vertCount * 3);
  const normal = new Float32Array(vertCount * 3);
  const color = new Float32Array(vertCount * 3);
  let offset = 0;
  for (const geo of prepared) {
    position.set(geo.attributes.position.array, offset * 3);
    normal.set(geo.attributes.normal.array, offset * 3);
    color.set(geo.attributes.color.array, offset * 3);
    offset += geo.attributes.position.count;
    geo.dispose();
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute("position", new THREE.BufferAttribute(position, 3));
  merged.setAttribute("normal", new THREE.BufferAttribute(normal, 3));
  merged.setAttribute("color", new THREE.BufferAttribute(color, 3));
  merged.computeBoundingSphere();
  return merged;
}

export const VERTEX_LAMBERT = new THREE.MeshLambertMaterial({ vertexColors: true });
