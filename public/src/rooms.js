// Low-poly room presets. Each room is built from primitives so it loads fast,
// needs no network, and gives every language the same vocabulary playground.
// Only the far walls are built (a dollhouse cutaway), so the desktop camera can
// look in and the Quest user can stand inside without a wall in their face.

import * as THREE from 'three';

const cache = new Map();

function material(color, opts = {}) {
  const {
    roughness = 0.82, metalness = 0.02, emissive = null,
    emissiveIntensity = 0, transparent = false, opacity = 1,
    side = THREE.FrontSide,
  } = opts;
  const key = [color, roughness, metalness, emissive, emissiveIntensity, transparent, opacity, side].join('|');
  if (!cache.has(key)) {
    cache.set(key, new THREE.MeshStandardMaterial({
      color, roughness, metalness,
      emissive: emissive || 0x000000,
      emissiveIntensity,
      transparent,
      opacity,
      side,
    }));
  }
  return cache.get(key);
}

function tileTexture(a, b, grout = '#c9d4d1', cells = 4) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const step = canvas.width / cells;
  ctx.fillStyle = grout;
  ctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < cells; y++) {
    for (let x = 0; x < cells; x++) {
      ctx.fillStyle = (x + y) % 2 ? a : b;
      ctx.fillRect(x * step + 2, y * step + 2, step - 4, step - 4);
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

function plankTexture(color = '#a9744f', line = '#8a5c3d') {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = line;
  ctx.lineWidth = 3;
  for (let i = 0; i <= 8; i++) {
    ctx.beginPath();
    ctx.moveTo(0, i * 32);
    ctx.lineTo(256, i * 32 + (i % 2 ? 8 : -8));
    ctx.stroke();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

class Builder {
  constructor(group, size) {
    this.group = group;
    this.size = size;
    this.surfaces = [];
    this.geometries = [];
  }

  mesh(geometry, mat, x, y, z, { rx = 0, ry = 0, rz = 0, surface = false } = {}) {
    const mesh = new THREE.Mesh(geometry, mat);
    mesh.position.set(x, y, z);
    mesh.rotation.set(rx, ry, rz);
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    this.group.add(mesh);
    this.geometries.push(geometry);
    if (surface) this.surfaces.push(mesh);
    return mesh;
  }

  box(w, h, d, color, x, y, z, opts = {}) {
    return this.mesh(new THREE.BoxGeometry(w, h, d), material(color, opts), x, y, z, opts);
  }

  cyl(rt, rb, h, seg, color, x, y, z, opts = {}) {
    return this.mesh(new THREE.CylinderGeometry(rt, rb, h, seg), material(color, opts), x, y, z, opts);
  }

  sphere(r, seg, color, x, y, z, opts = {}) {
    return this.mesh(new THREE.SphereGeometry(r, seg, Math.max(4, Math.round(seg / 2))), material(color, opts), x, y, z, opts);
  }

  cone(r, h, seg, color, x, y, z, opts = {}) {
    return this.mesh(new THREE.ConeGeometry(r, h, seg), material(color, opts), x, y, z, opts);
  }

  floor(w, d, texture, color = '#d8cfc0') {
    const geo = new THREE.PlaneGeometry(w, d);
    const mat = texture
      ? new THREE.MeshStandardMaterial({ map: texture, roughness: 0.9, metalness: 0 })
      : material(color);
    if (texture) {
      texture.repeat.set(w / 0.7, d / 0.7);
    }
    return this.mesh(geo, mat, 0, 0, 0, { rx: -Math.PI / 2, surface: true });
  }

  wallBack(color, h) {
    const { w, d } = this.size;
    return this.box(w, h, 0.12, color, 0, h / 2, -d / 2 + 0.06);
  }

  wallLeft(color, h) {
    const { d } = this.size;
    return this.box(0.12, h, d, color, -this.size.w / 2 + 0.06, h / 2, 0);
  }

  baseboard(color, h = 0.12) {
    const { w, d } = this.size;
    this.box(w, h, 0.06, color, 0, h / 2, -d / 2 + 0.13);
    this.box(0.06, h, d, color, -w / 2 + 0.13, h / 2, 0);
  }

  window(x, y, z, w = 1.4, h = 1.1, { ry = 0 } = {}) {
    const frame = '#f4efe4';
    this.box(w + 0.12, h + 0.12, 0.05, frame, x, y, z, { ry });
    this.box(w, h, 0.02, '#bfe6ef', x, y, z + 0.035, { ry, emissive: '#bfe6ef', emissiveIntensity: 0.35 });
    this.box(w + 0.16, 0.06, 0.14, frame, x, y - h / 2 - 0.06, z + 0.06, { ry, surface: true });
  }

  painting(x, y, z, w, h, color, { ry = 0 } = {}) {
    this.box(w + 0.08, h + 0.08, 0.05, '#6b4b2f', x, y, z, { ry });
    this.box(w, h, 0.02, color, x, y, z + 0.04, { ry });
  }

  rug(w, d, color, x = 0, z = 0) {
    this.mesh(new THREE.PlaneGeometry(w, d), material(color, { roughness: 1 }), x, 0.012, z, { rx: -Math.PI / 2, surface: true });
  }

  tree(x, z, scale = 1, kind = 'round') {
    this.cyl(0.09 * scale, 0.13 * scale, 0.8 * scale, 6, '#79553a', x, 0.4 * scale, z);
    if (kind === 'pine') {
      this.cone(0.55 * scale, 1.0 * scale, 7, '#3f7a4e', x, 1.15 * scale, z);
      this.cone(0.42 * scale, 0.8 * scale, 7, '#4b8e5c', x, 1.65 * scale, z);
      this.cone(0.28 * scale, 0.6 * scale, 7, '#57a069', x, 2.05 * scale, z);
    } else {
      this.sphere(0.55 * scale, 7, '#4f8a52', x, 1.25 * scale, z);
      this.sphere(0.38 * scale, 7, '#5da05e', x + 0.28 * scale, 1.05 * scale, z + 0.1 * scale);
    }
  }
}

function kitchen(size) {
  const b = new Builder(new THREE.Group(), size);
  const { w, d, h } = size;
  const wood = '#a9744f';
  const cabinet = '#6d8b79';
  const counter = '#e4ded0';
  const steel = '#aab3b8';
  const wall = '#e9e3d7';

  b.floor(w, d, tileTexture('#e7dfd0', '#ddd3c2', '#cfc4b2', 3));
  b.wallBack(wall, h);
  b.wallLeft(wall, h);
  b.baseboard('#c9bfae');
  b.window(-1.6, 1.7, -d / 2 + 0.14, 1.5, 1.1);
  b.window(1.2, 1.7, -d / 2 + 0.14, 1.5, 1.1);

  // Back counter run
  b.box(4.2, 0.86, 0.62, cabinet, -0.8, 0.43, -d / 2 + 0.45);
  b.box(4.4, 0.08, 0.7, counter, -0.8, 0.9, -d / 2 + 0.45, { surface: true });
  for (let i = 0; i < 7; i++) {
    b.box(0.5, 0.62, 0.04, '#5c7a69', -2.62 + i * 0.58, 0.42, -d / 2 + 0.78);
  }
  // Sink
  b.box(0.62, 0.06, 0.38, steel, -1.7, 0.95, -d / 2 + 0.45);
  b.cyl(0.03, 0.03, 0.28, 8, steel, -1.7, 1.1, -d / 2 + 0.32);
  b.cyl(0.02, 0.02, 0.2, 8, steel, -1.7, 1.24, -d / 2 + 0.4, { rx: Math.PI / 2 });
  // Stove + hood
  b.box(0.8, 0.9, 0.64, steel, 0.9, 0.45, -d / 2 + 0.45);
  b.box(0.84, 0.05, 0.68, '#3b4448', 0.9, 0.93, -d / 2 + 0.45, { surface: true });
  for (let i = 0; i < 4; i++) {
    b.cyl(0.09, 0.09, 0.02, 10, '#22282b', 0.7 + (i % 2) * 0.38, 0.965, -d / 2 + 0.32 + Math.floor(i / 2) * 0.26);
  }
  b.box(0.9, 0.18, 0.5, steel, 0.9, 2.05, -d / 2 + 0.35);
  // Fridge
  b.box(0.8, 1.85, 0.72, '#dfe3e4', 2.35, 0.93, -d / 2 + 0.48);
  b.box(0.04, 0.9, 0.05, '#9aa3a6', 2.0, 1.15, -d / 2 + 0.85);
  b.box(0.76, 0.02, 0.68, '#c5ccce', 2.35, 0.72, -d / 2 + 0.48);
  // Upper cabinets
  for (let i = 0; i < 4; i++) {
    b.box(0.72, 0.62, 0.3, cabinet, -2.3 + i * 0.78, 1.9, -d / 2 + 0.24);
  }

  // Island + stools
  b.box(1.5, 0.84, 0.85, cabinet, 0.1, 0.42, 0.15);
  b.box(1.6, 0.08, 0.95, counter, 0.1, 0.88, 0.15, { surface: true });
  b.box(1.2, 0.06, 0.5, wood, 0.1, 0.92, 0.2);
  for (const x of [-0.35, 0.55]) {
    b.cyl(0.035, 0.035, 0.62, 7, '#454b4f', x, 0.31, 1.02);
    b.cyl(0.16, 0.18, 0.05, 12, '#b98a5c', x, 0.65, 1.02, { surface: true });
  }

  // Hanging lamps
  for (const x of [-1.3, 0.9]) {
    b.cyl(0.012, 0.012, 0.7, 5, '#3c3c3c', x, 2.35, 0.15);
    b.cone(0.22, 0.22, 10, '#f0c977', x, 1.95, 0.15, { emissive: '#ffcf6b', emissiveIntensity: 0.5 });
  }

  // A little shelf of jars
  for (let i = 0; i < 4; i++) {
    b.cyl(0.055, 0.055, 0.16, 8, ['#c96b4f', '#d8b45a', '#7fae7a', '#8fa8c9'][i], -2.4 + i * 0.2, 1.03, -d / 2 + 0.35, { surface: true });
  }

  return { group: b.group, surfaces: b.surfaces, size };
}

function bedroom(size) {
  const b = new Builder(new THREE.Group(), size);
  const { w, d, h } = size;
  const cream = '#efe6d8';
  const wood = '#8b5e3c';
  const linen = '#f4f1ea';
  const accent = '#7d97a8';

  b.floor(w, d, plankTexture('#a9744f', '#8f5f3f'));
  b.wallBack('#e8dfd2', h);
  b.wallLeft('#e8dfd2', h);
  b.baseboard('#c7b79f');
  b.window(0.2, 1.75, -d / 2 + 0.14, 1.8, 1.2);
  b.painting(-1.85, 1.7, -d / 2 + 0.14, 0.9, 0.65, '#8fa8b8');

  // Bed against the back wall
  b.box(2.1, 0.32, 1.7, wood, -0.55, 0.16, -d / 2 + 1.25);
  b.box(1.95, 0.28, 1.5, linen, -0.55, 0.46, -d / 2 + 1.25, { surface: true });
  b.box(2.1, 0.9, 0.12, wood, -0.55, 0.55, -d / 2 + 0.4);
  b.box(0.7, 0.16, 0.4, '#ffffff', -1.0, 0.66, -d / 2 + 0.65, { rx: -0.12 });
  b.box(0.7, 0.16, 0.4, '#ffffff', -0.1, 0.66, -d / 2 + 0.65, { rx: -0.12 });
  b.box(1.95, 0.08, 0.9, accent, -0.55, 0.62, -d / 2 + 1.55, { surface: true });
  // Nightstands + lamps
  for (const x of [-1.85, 0.75]) {
    b.box(0.5, 0.5, 0.45, wood, x, 0.25, -d / 2 + 0.7);
    b.cyl(0.02, 0.02, 0.3, 6, '#c9a24f', x, 0.65, -d / 2 + 0.7);
    b.cone(0.15, 0.2, 10, '#f2cf8a', x, 0.83, -d / 2 + 0.7, { emissive: '#ffcf6b', emissiveIntensity: 0.35 });
    b.box(0.52, 0.04, 0.47, '#d9cbb7', x, 0.52, -d / 2 + 0.7, { surface: true });
  }
  // Wardrobe
  b.box(1.1, 2.0, 0.6, wood, w / 2 - 0.95, 1.0, -d / 2 + 0.4);
  b.box(0.04, 1.9, 0.62, '#6f4a2e', w / 2 - 0.95, 1.0, -d / 2 + 0.4);
  // Rug
  b.rug(2.4, 1.7, '#b98a6a', -0.3, 0.6);
  // Reading chair
  b.box(0.72, 0.4, 0.7, '#7d97a8', 1.6, 0.2, 1.1, { surface: true });
  b.box(0.72, 0.7, 0.14, '#7d97a8', 1.6, 0.62, 0.77);
  b.box(0.12, 0.5, 0.6, '#7d97a8', 1.95, 0.4, 1.1);
  b.box(0.12, 0.5, 0.6, '#7d97a8', 1.25, 0.4, 1.1);
  // Small plant
  b.cyl(0.16, 0.12, 0.24, 8, '#c97a5a', 2.1, 0.12, 1.9);
  b.sphere(0.24, 6, '#4f8a52', 2.1, 0.42, 1.9);
  return { group: b.group, surfaces: b.surfaces, size };
}

function bathroom(size) {
  const b = new Builder(new THREE.Group(), size);
  const { w, d, h } = size;
  const tile = tileTexture('#cfe3e0', '#bdd6d2', '#a9c3bf', 4);
  const porcelain = '#f7fbfa';
  const brass = '#c9a24f';
  const wall = '#dcebe8';

  b.floor(w, d, tile);
  b.wallBack(wall, h);
  b.wallLeft(wall, h);
  b.baseboard('#c2d6d2');
  b.window(1.2, 1.75, -d / 2 + 0.14, 1.0, 0.9);

  // Bathtub against the left wall
  b.box(0.95, 0.6, 1.9, porcelain, -w / 2 + 0.65, 0.3, -0.2);
  b.box(0.75, 0.08, 1.68, '#dff2ef', -w / 2 + 0.65, 0.58, -0.2, { surface: true });
  b.box(0.78, 0.05, 1.7, '#8fc9c4', -w / 2 + 0.65, 0.55, -0.2);
  b.cyl(0.03, 0.03, 0.3, 8, brass, -w / 2 + 0.9, 0.75, -0.95);
  // Toilet
  b.box(0.4, 0.42, 0.6, porcelain, 1.55, 0.21, -d / 2 + 0.7);
  b.cyl(0.24, 0.26, 0.12, 14, porcelain, 1.55, 0.48, -d / 2 + 0.55, { surface: true });
  b.box(0.42, 0.55, 0.16, porcelain, 1.55, 0.55, -d / 2 + 0.32);
  // Vanity + mirror
  b.box(1.2, 0.8, 0.5, '#9ab8b3', 0.1, 0.4, -d / 2 + 0.35);
  b.box(1.28, 0.06, 0.56, porcelain, 0.1, 0.83, -d / 2 + 0.35, { surface: true });
  b.cyl(0.16, 0.18, 0.1, 14, porcelain, 0.1, 0.9, -d / 2 + 0.35);
  b.cyl(0.025, 0.025, 0.24, 8, brass, 0.1, 1.02, -d / 2 + 0.2);
  b.box(1.0, 0.8, 0.03, '#bfe6ef', 0.1, 1.6, -d / 2 + 0.14, { emissive: '#bfe6ef', emissiveIntensity: 0.25 });
  // Towels
  b.box(0.04, 0.5, 0.35, '#e9a9a0', 0.72, 0.85, -d / 2 + 0.16);
  b.box(0.04, 0.5, 0.35, '#e9a9a0', 0.6, 0.85, -d / 2 + 0.16);
  // Plant
  b.cyl(0.14, 0.11, 0.22, 8, '#c97a5a', 1.8, 0.11, 1.2);
  b.sphere(0.22, 6, '#4f8a52', 1.8, 0.38, 1.2);
  // Bath mat
  b.rug(0.9, 0.6, '#9ec9c4', -0.9, 1.1);
  return { group: b.group, surfaces: b.surfaces, size };
}

function mansion(size) {
  const b = new Builder(new THREE.Group(), size);
  const { w, d, h } = size;
  const wall = '#e6ddcd';
  const marble = tileTexture('#e9e5da', '#dcd6c8', '#b7ad9a', 4);
  const gold = '#c9a24f';
  const red = '#8e3f3a';

  b.floor(w, d, marble);
  b.wallBack(wall, h);
  b.wallLeft(wall, h);
  b.baseboard('#b7a98f', 0.2);
  // Tall windows
  for (const x of [-2.6, 0, 2.6]) {
    b.box(1.3, 2.4, 0.08, '#d8cdb9', x, 1.5, -d / 2 + 0.14);
    b.box(1.1, 2.2, 0.02, '#cfe8f0', x, 1.5, -d / 2 + 0.19, { emissive: '#cfe8f0', emissiveIntensity: 0.28 });
  }
  // Columns
  for (const z of [-1.8, 1.2]) {
    for (const x of [-2.4, 2.4]) {
      b.cyl(0.17, 0.2, 2.7, 10, '#f2ead9', x, 1.35, z);
      b.box(0.5, 0.18, 0.5, '#e4dac6', x, 2.72, z);
      b.box(0.46, 0.12, 0.46, '#d8ccb6', x, 0.06, z);
    }
  }
  // Chandelier
  b.cyl(0.02, 0.02, 0.8, 6, gold, 0, 2.5, 0);
  b.cyl(0.5, 0.56, 0.12, 14, gold, 0, 2.08, 0);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    b.cyl(0.3, 0.3, 0.02, 8, gold, Math.cos(a) * 0.42, 2.02, Math.sin(a) * 0.42);
    b.sphere(0.055, 6, '#ffe6a8', Math.cos(a) * 0.42, 2.1, Math.sin(a) * 0.42, { emissive: '#ffcf6b', emissiveIntensity: 1.2 });
  }
  // Grand rug + seating
  b.rug(4.4, 3.0, red, 0, 0.4);
  for (const x of [-1.5, 1.5]) {
    b.box(1.7, 0.52, 0.75, red, x, 0.26, 1.55, { surface: true });
    b.box(1.7, 0.62, 0.16, red, x, 0.78, 1.93);
    b.box(0.14, 0.45, 0.75, red, x - 0.85, 0.52, 1.55);
    b.box(0.14, 0.45, 0.75, red, x + 0.85, 0.52, 1.55);
  }
  b.box(1.6, 0.45, 0.8, '#6f4a2e', 0, 0.22, 1.3);
  b.box(1.7, 0.06, 0.9, '#8b5e3c', 0, 0.48, 1.3, { surface: true });
  // Fireplace
  b.box(1.8, 1.5, 0.5, '#c9c2b4', 0, 0.75, -d / 2 + 0.4);
  b.box(1.2, 0.9, 0.1, '#2e2a27', 0, 0.6, -d / 2 + 0.67);
  b.box(1.4, 0.1, 0.3, '#dcd3c2', 0, 1.55, -d / 2 + 0.5, { surface: true });
  // Painting
  b.painting(-3.3, 1.8, -d / 2 + 0.16, 1.0, 0.8, '#5c7a8a');
  return { group: b.group, surfaces: b.surfaces, size };
}

function elephant(b, x, z, s = 1) {
  const gray = '#9aa0a3';
  b.sphere(0.55 * s, 8, gray, x, 0.75 * s, z);
  b.sphere(0.34 * s, 7, gray, x + 0.62 * s, 0.85 * s, z);
  b.cyl(0.1 * s, 0.16 * s, 0.7 * s, 7, gray, x + 0.92 * s, 0.5 * s, z, { rz: -0.5 });
  for (const [dx, dz] of [[-0.35, -0.25], [-0.35, 0.25], [0.35, -0.25], [0.35, 0.25]]) {
    b.cyl(0.09 * s, 0.11 * s, 0.45 * s, 6, gray, x + dx * s, 0.22 * s, z + dz * s);
  }
  for (const dz of [-0.28, 0.28]) {
    b.mesh(new THREE.SphereGeometry(0.26 * s, 6, 4), material(gray), x + 0.5 * s, 0.92 * s, z + dz * s, { rz: 0.3 });
  }
  b.cone(0.05 * s, 0.3 * s, 5, '#f4f1e8', x + 0.82 * s, 0.45 * s, z, { rz: -1.2 });
}

function giraffe(b, x, z, s = 1) {
  const tan = '#d9a45f';
  const dark = '#9a6a35';
  b.sphere(0.4 * s, 7, tan, x, 1.55 * s, z);
  b.cyl(0.11 * s, 0.13 * s, 1.25 * s, 6, tan, x + 0.34 * s, 2.2 * s, z, { rz: -0.15 });
  b.sphere(0.19 * s, 6, tan, x + 0.44 * s, 2.85 * s, z);
  for (const dz of [-0.2, 0.2]) b.cone(0.04 * s, 0.18 * s, 5, dark, x + 0.5 * s, 3.0 * s, z + dz * s);
  for (const [dx, dz] of [[-0.25, -0.16], [-0.25, 0.16], [0.25, -0.16], [0.25, 0.16]]) {
    b.cyl(0.05 * s, 0.06 * s, 1.2 * s, 6, dark, x + dx * s, 0.6 * s, z + dz * s);
  }
  b.cyl(0.03 * s, 0.03 * s, 0.6 * s, 5, dark, x - 0.36 * s, 1.35 * s, z, { rz: 0.5 });
}

function lion(b, x, z, s = 1) {
  const gold = '#d0a24f';
  b.sphere(0.35 * s, 7, gold, x, 0.65 * s, z);
  b.sphere(0.24 * s, 7, gold, x + 0.4 * s, 0.75 * s, z);
  b.sphere(0.3 * s, 7, '#a87433', x + 0.4 * s, 0.75 * s, z);
  b.sphere(0.18 * s, 6, '#e8c98a', x + 0.52 * s, 0.75 * s, z);
  for (const [dx, dz] of [[-0.2, -0.15], [-0.2, 0.15], [0.2, -0.15], [0.2, 0.15]]) {
    b.cyl(0.05 * s, 0.06 * s, 0.4 * s, 6, '#b8873e', x + dx * s, 0.2 * s, z + dz * s);
  }
  b.cyl(0.025 * s, 0.025 * s, 0.5 * s, 5, '#b8873e', x - 0.38 * s, 0.65 * s, z, { rz: 0.9 });
}

function zoo(size) {
  const b = new Builder(new THREE.Group(), size);
  const { w, d } = size;
  const grass = '#6f9d55';
  const path = '#c2a878';
  const fence = '#8b6a45';

  b.floor(w, d, null, grass);
  // Path
  b.mesh(new THREE.PlaneGeometry(w * 0.86, 0.9), material(path, { roughness: 1 }), 0, 0.011, 0.5, { rx: -Math.PI / 2, surface: true });
  b.mesh(new THREE.PlaneGeometry(0.9, d * 0.7), material(path, { roughness: 1 }), -0.8, 0.011, -1.5, { rx: -Math.PI / 2, surface: true });
  // Pond
  b.mesh(new THREE.CircleGeometry(1.15, 16), material('#4a9bb8', { roughness: 0.2, metalness: 0.3 }), 2.5, 0.02, -1.2, { rx: -Math.PI / 2, surface: true });
  b.mesh(new THREE.TorusGeometry(1.15, 0.08, 6, 20), material('#9b8a6a'), 2.5, 0.03, -1.2, { rx: Math.PI / 2 });
  // Fences
  for (const [x1, z1, x2, z2] of [
    [-3.6, -3.2, 3.6, -3.2],
    [-3.6, -3.2, -3.6, 2.6],
    [3.6, -3.2, 3.6, 2.6],
  ]) {
    const length = Math.hypot(x2 - x1, z2 - z1);
    const posts = Math.max(2, Math.round(length / 0.65));
    for (let i = 0; i <= posts; i++) {
      const t = i / posts;
      b.box(0.09, 0.9, 0.09, fence, x1 + (x2 - x1) * t, 0.45, z1 + (z2 - z1) * t);
    }
    b.box(Math.abs(x2 - x1) || 0.07, 0.06, Math.abs(z2 - z1) || 0.07, fence, (x1 + x2) / 2, 0.68, (z1 + z2) / 2);
    b.box(Math.abs(x2 - x1) || 0.07, 0.06, Math.abs(z2 - z1) || 0.07, fence, (x1 + x2) / 2, 0.38, (z1 + z2) / 2);
  }
  // Trees + rocks
  b.tree(-2.6, -2.4, 1.15, 'pine');
  b.tree(2.9, 1.6, 1.0);
  b.tree(-3.0, 1.5, 0.8, 'pine');
  b.tree(1.0, -2.7, 0.9);
  for (const [x, z, s] of [[-1.6, -2.0, 0.3], [1.8, 2.0, 0.22], [3.0, -2.5, 0.26]]) {
    b.sphere(s, 5, '#8f8a7e', x, s * 0.6, z, { roughness: 1 });
  }
  // Animals
  elephant(b, -1.9, -1.2, 1.0);
  giraffe(b, 1.6, -1.6, 0.95);
  lion(b, 2.2, 1.4, 1.0);
  // Sign
  b.box(0.06, 1.2, 0.06, '#6f4a2e', 0, 0.6, 2.2);
  b.box(0.9, 0.5, 0.06, '#f0e4c8', 0, 1.2, 2.2);
  // Picnic table
  b.box(1.1, 0.08, 0.6, '#a9744f', 0.1, 0.72, 2.0, { surface: true });
  for (const dx of [-0.42, 0.42]) b.box(0.08, 0.7, 0.5, '#8b5e3c', 0.1 + dx, 0.35, 2.0);
  b.box(1.1, 0.06, 0.28, '#a9744f', 0.1, 0.42, 1.55, { surface: true });
  b.box(1.1, 0.06, 0.28, '#a9744f', 0.1, 0.42, 2.45, { surface: true });

  return { group: b.group, surfaces: b.surfaces, size };
}

export const ROOMS = {
  kitchen: {
    id: 'kitchen', label: 'Kitchen', emoji: '🍳',
    size: { w: 6, d: 5, h: 2.8 },
    spawn: { x: 0, z: 1.7, yaw: 0 },
    hint: 'Counters, an island, a fridge, and a stove.',
    build: kitchen,
  },
  bedroom: {
    id: 'bedroom', label: 'Bedroom', emoji: '🛏️',
    size: { w: 5, d: 4.6, h: 2.7 },
    spawn: { x: 0, z: 1.5, yaw: 0 },
    hint: 'A bed, a wardrobe, a reading chair, and a rug.',
    build: bedroom,
  },
  bathroom: {
    id: 'bathroom', label: 'Bathroom', emoji: '🛁',
    size: { w: 4.2, d: 3.8, h: 2.6 },
    spawn: { x: 0, z: 1.2, yaw: 0 },
    hint: 'A tub, a toilet, a vanity, and a mirror.',
    build: bathroom,
  },
  mansion: {
    id: 'mansion', label: 'Mansion', emoji: '🏛️',
    size: { w: 9, d: 7.5, h: 3.4 },
    spawn: { x: 0, z: 2.6, yaw: 0 },
    hint: 'Columns, a chandelier, a fireplace, and sofas.',
    build: mansion,
  },
  zoo: {
    id: 'zoo', label: 'Zoo', emoji: '🦁',
    size: { w: 8, d: 7, h: 3 },
    spawn: { x: 0, z: 2.6, yaw: 0 },
    hint: 'A pond, paths, enclosures, and low-poly animals.',
    build: zoo,
  },
};

export const ROOM_ORDER = ['kitchen', 'bedroom', 'bathroom', 'mansion', 'zoo'];

export function buildRoom(id) {
  const preset = ROOMS[id] || ROOMS.kitchen;
  const { group, surfaces, size } = preset.build(preset.size);
  group.name = `room:${preset.id}`;
  for (const mesh of surfaces) mesh.userData.surface = true;
  return { preset, group, surfaces, size };
}
