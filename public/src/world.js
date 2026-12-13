import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { TransformControls } from 'three/addons/controls/TransformControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { VRButton } from 'three/addons/webxr/VRButton.js?v=2';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { buildRoom, ROOMS, ROOM_ORDER } from './rooms.js';

const ACCENT = 0x37e6c4;
const BG = {
  kitchen: '#141110', bedroom: '#151110', bathroom: '#101716',
  mansion: '#14110e', zoo: '#8db8c6',
};

function baseSizeFor(query = '', kind = 'prop') {
  const text = `${query} ${kind}`.toLowerCase();
  if (kind === 'food' || /\b(apple|banana|lemon|lime|fruit|egg|cup|mug|plate)\b/.test(text)) return 0.09;
  if (/\b(sofa|couch|chair|table|desk|bed|wardrobe|shelf|fridge|stove|bench|door)\b/.test(text)) return 0.8;
  if (/\b(lamp|plant|book|bottle|vase|jar|clock|toy)\b/.test(text)) return 0.26;
  if (kind === 'furniture') return 0.8;
  return 0.3;
}

function thumbUrl(url) {
  // Direct HTTPS thumbnails work on both the Node server and GitHub Pages.
  // The old /api/thumb proxy does not exist in the static build.
  return url || '';
}

function makeLabel({ english, hindi, roman, gloss }) {
  const canvas = document.createElement('canvas');
  canvas.width = 768;
  canvas.height = 400;
  const ctx = canvas.getContext('2d');

  ctx.clearRect(0, 0, 768, 400);
  ctx.fillStyle = 'rgba(7, 13, 18, 0.88)';
  ctx.beginPath();
  ctx.roundRect(6, 6, 756, 388, 42);
  ctx.fill();
  ctx.strokeStyle = 'rgba(55, 230, 196, 0.55)';
  ctx.lineWidth = 4;
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(220, 240, 248, 0.72)';
  ctx.font = '500 34px system-ui, sans-serif';
  ctx.fillText(String(english || 'object').slice(0, 30), 42, 72);

  ctx.fillStyle = '#f2fffb';
  ctx.font = '600 78px "Kohinoor Devanagari", "Noto Sans Devanagari", system-ui, sans-serif';
  ctx.fillText(hindi || english || 'object', 42, 168, 600);

  if (roman) {
    ctx.fillStyle = '#8ff2dd';
    ctx.font = '500 36px "SF Mono", ui-monospace, monospace';
    ctx.fillText(roman, 44, 218, 600);
  }

  if (gloss) {
    ctx.fillStyle = 'rgba(225, 242, 250, 0.72)';
    ctx.font = '400 28px system-ui, sans-serif';
    ctx.fillText(String(gloss).slice(0, 44), 44, 268, 640);
  }

  ctx.textAlign = 'right';
  ctx.font = '400 46px system-ui, sans-serif';
  ctx.fillText('🔊', 712, 172);

  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(143, 166, 179, 0.55)';
  ctx.font = '500 24px "SF Mono", ui-monospace, monospace';
  ctx.fillText('TRIGGER / CLICK TO HEAR', 384, 342);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  const material = new THREE.SpriteMaterial({ map: texture, transparent: true, depthTest: true });
  const sprite = new THREE.Sprite(material);
  sprite.scale.set(0.62, 0.323, 1);
  sprite.userData.dispose = () => { texture.dispose(); material.dispose(); };
  return sprite;
}

function fitModel(object, target) {
  const box = new THREE.Box3().setFromObject(object);
  const size = new THREE.Vector3();
  box.getSize(size);
  const max = Math.max(size.x, size.y, size.z) || 1;
  object.scale.setScalar(target / max);
  box.setFromObject(object);
  const center = new THREE.Vector3();
  box.getCenter(center);
  object.position.x -= center.x;
  object.position.z -= center.z;
  object.position.y -= box.min.y;
}

function procedural(asset) {
  const color = asset?.color || '#37e6c4';
  const material = new THREE.MeshStandardMaterial({ color, roughness: 0.45, metalness: 0.05 });
  const shape = asset?.shape || 'sphere';
  let mesh;
  if (shape === 'box') mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), material);
  else if (shape === 'cylinder') mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 1, 20), material);
  else if (shape === 'cone') mesh = new THREE.Mesh(new THREE.ConeGeometry(0.5, 1, 20), material);
  else mesh = new THREE.Mesh(new THREE.SphereGeometry(0.5, 24, 16), material);
  const group = new THREE.Group();
  group.add(mesh);
  group.userData.owned = true;
  return group;
}

function loadImage(url) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.crossOrigin = 'anonymous';
    image.onload = () => resolve(image);
    image.onerror = reject;
    image.src = url;
  });
}

function cleanTransform(transform) {
  const t = transform || {};
  const pos = Array.isArray(t.position) ? t.position : null;
  const rot = Array.isArray(t.rotation) ? t.rotation : null;
  const scale = Number(t.scale);
  return {
    position: pos && pos.length === 3 && pos.every(Number.isFinite) ? pos.map(Number) : null,
    rotation: rot && rot.length === 3 && rot.every(Number.isFinite) ? rot.map(Number) : [0, 0, 0],
    scale: Number.isFinite(scale) ? THREE.MathUtils.clamp(scale, 0.05, 20) : 1,
  };
}

function drawWorldPanelMesh(mesh, text, active = false, fontSize = 42) {
  const { canvas, context, texture } = mesh.userData;
  context.clearRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = active ? '#37e6c4' : '#10202a';
  context.beginPath();
  context.roundRect(4, 4, canvas.width - 8, canvas.height - 8, 24);
  context.fill();
  context.strokeStyle = active ? '#c8fff3' : 'rgba(143, 242, 221, 0.5)';
  context.lineWidth = 5;
  context.stroke();
  context.fillStyle = active ? '#04241f' : '#e9f6ff';
  context.font = `600 ${fontSize}px system-ui, sans-serif`;
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillText(String(text), canvas.width / 2, canvas.height / 2, canvas.width - 32);
  texture.needsUpdate = true;
}

function createWorldPanelMesh(text, width, height, active = false, fontSize = 42) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 160;
  const context = canvas.getContext('2d');
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(width, height),
    new THREE.MeshBasicMaterial({ map: texture, transparent: true, side: THREE.DoubleSide }),
  );
  mesh.userData.canvas = canvas;
  mesh.userData.context = context;
  mesh.userData.texture = texture;
  drawWorldPanelMesh(mesh, text, active, fontSize);
  return mesh;
}

export class World {
  constructor(canvas, callbacks = {}) {
    this.callbacks = callbacks;
    this.roomId = null;
    this.records = [];
    this.selected = null;
    this.placement = null;
    this.spatialTiles = [];
    this.spatialGroup = null;
    this.spatialPick = null;
    this.grabbed = null;
    this.grabs = new Map();
    this.twoHandGrab = null;
    this.xrSearchText = '';
    this.xrSearchGroup = null;
    this.xrSearchTiles = [];
    this.xrSearchField = null;
    this.xrSearchLauncher = null;
    this.xrToolGroup = null;
    this.xrToolTiles = [];
    this.voiceController = null;
    this.activeMode = 'translate';
    this.statusTimer = 0;
    this.lastFrame = 0;
    this.pendingAlign = false;
    this.placementToken = 0;
    this.xrHeightOffset = 0;

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.xr.enabled = true;
    this.renderer.xr.setReferenceSpaceType('local-floor');

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(BG.kitchen);

    this.camera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.03, 80);
    this.camera.position.set(0, 1.65, 1.7);

    this.scene.add(this.camera);
    this.walkSpeed = 2.1;

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.02).texture;

    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enablePan = false;
    this.controls.minDistance = 0.8;
    this.controls.maxDistance = 14;
    this.controls.maxPolarAngle = Math.PI * 0.495;
    this.controls.update();

    this.scene.add(new THREE.HemisphereLight(0xcfeaff, 0x2a1f16, 1.45));
    const key = new THREE.DirectionalLight(0xfff2dd, 2.1);
    key.position.set(3, 6, 4);
    this.scene.add(key);
    const fill = new THREE.PointLight(ACCENT, 10, 8, 2);
    fill.position.set(-3, 2.4, -1.5);
    this.scene.add(fill);

    this.palaceRoot = new THREE.Group();
    this.scene.add(this.palaceRoot);
    this.objectRoot = new THREE.Group();
    this.palaceRoot.add(this.objectRoot);

    this.reticle = new THREE.Mesh(
      new THREE.RingGeometry(0.13, 0.16, 40),
      new THREE.MeshBasicMaterial({ color: ACCENT, transparent: true, opacity: 0.85, side: THREE.DoubleSide }),
    );
    this.reticle.rotation.x = -Math.PI / 2;
    this.reticle.visible = false;
    this.scene.add(this.reticle);

    this.selectionRing = new THREE.Mesh(
      new THREE.RingGeometry(0.22, 0.26, 40),
      new THREE.MeshBasicMaterial({ color: 0xffcf6b, transparent: true, opacity: 0.85, side: THREE.DoubleSide }),
    );
    this.selectionRing.rotation.x = -Math.PI / 2;
    this.selectionRing.visible = false;
    this.scene.add(this.selectionRing);

    this.loader = new GLTFLoader();
    this.gltfCache = new Map();
    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2();
    this.down = null;
    this.keys = new Set();

    this.transform = new TransformControls(this.camera, this.renderer.domElement);
    this.transform.setSize(0.9);
    this.transform.addEventListener('dragging-changed', (event) => {
      this.controls.enabled = !event.value;
    });
    this.transform.addEventListener('objectChange', () => {
      if (this.selected) this.syncRecord(this.selected);
    });
    this.scene.add(this.transform.getHelper());

    this.buildStatusPanel();
    this.bindPointer();
    this.setupXR();
    this.setRoom('kitchen');

    window.addEventListener('resize', () => this.resize());
    window.addEventListener('keydown', (e) => this.keys.add(e.key.toLowerCase()));
    window.addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase()));
    this.resize();
    this.renderer.setAnimationLoop((time) => this.tick(time));
  }

  // ---------- rooms ----------

  isPresenting() {
    return this.renderer.xr.isPresenting;
  }

  setRoom(id) {
    const nextId = ROOMS[id] ? id : 'kitchen';
    if (this.roomId === nextId && this.room) {
      this.refreshVisibility();
      this.callbacks.onRoom?.(this.roomId);
      return;
    }
    const old = this.room?.group;
    if (old) {
      this.palaceRoot.remove(old);
      // Room geometry is built fresh for each room; materials are shared from
      // a module cache and must not be disposed here.
      old.traverse((child) => { if (child.geometry) child.geometry.dispose(); });
    }

    const built = buildRoom(nextId);
    this.room = built;
    this.roomId = built.preset.id;
    this.palaceRoot.add(built.group);

    this.scene.background = new THREE.Color(BG[this.roomId] || BG.kitchen);
    this.scene.fog = this.roomId === 'zoo' ? new THREE.Fog(BG.zoo, 10, 32) : null;

    this.deselect();
    this.cancelPlacement();
    this.hideSpatialResults();
    this.refreshVisibility();

    if (this.renderer.xr.isPresenting) {
      this.pendingAlign = true;
      this.tryAlignRoom();
    } else {
      this.resetView();
    }

    this.setStatus(`${built.preset.emoji} ${built.preset.label}: ${built.preset.hint}`, 'ready');
    this.callbacks.onRoom?.(this.roomId);
  }

  cycleRoom(direction = 1) {
    const index = ROOM_ORDER.indexOf(this.roomId);
    const next = ROOM_ORDER[(index + direction + ROOM_ORDER.length) % ROOM_ORDER.length];
    this.setRoom(next);
    return next;
  }

  resetView() {
    const { spawn, size } = this.room.preset;
    this.palaceRoot.position.set(0, 0, 0);
    this.palaceRoot.rotation.set(0, 0, 0);
    this.camera.position.set(spawn.x, 1.65, spawn.z);
    this.controls.target.set(0, 1.15, Math.min(0, -size.d / 4));
    this.controls.maxDistance = Math.max(8, size.w * 1.6);
    this.controls.update();
  }

  recenterXR() {
    this.pendingAlign = true;
  }

  headWorldPosition() {
    const cam = this.renderer.xr.getCamera();
    const pos = new THREE.Vector3();
    cam.getWorldPosition(pos);
    return pos;
  }

  tryAlignRoom() {
    if (!this.pendingAlign) return;
    this.placeRoomAtReferenceOrigin();
    this.pendingAlign = false;
  }

  placeRoomAtReferenceOrigin() {
    const { spawn } = this.room.preset;
    const yaw = spawn.yaw || 0;
    const local = new THREE.Vector3(spawn.x, 0, spawn.z)
      .applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
    this.palaceRoot.rotation.set(0, yaw, 0);
    this.palaceRoot.position.set(-local.x, this.xrHeightOffset, -local.z);
  }

  refreshVisibility() {
    for (const record of this.records) record.group.visible = record.room === this.roomId;
  }

  // ---------- objects ----------

  baseSize(item) {
    return baseSizeFor(item.query || item.asset?.name, item.asset?.kind);
  }

  async loadModel(asset) {
    if (asset?.url) {
      if (!this.gltfCache.has(asset.url)) {
        this.gltfCache.set(asset.url, this.loader.loadAsync(asset.url).then((gltf) => gltf.scene));
      }
      try {
        return (await this.gltfCache.get(asset.url)).clone(true);
      } catch (err) {
        console.warn('glTF load failed; using stand-in', err);
      }
    }
    return procedural(asset);
  }

  defaultPoint() {
    const cam = this.renderer.xr.isPresenting ? this.renderer.xr.getCamera() : this.camera;
    const pos = new THREE.Vector3();
    cam.getWorldPosition(pos);
    const dir = new THREE.Vector3();
    cam.getWorldDirection(dir);
    dir.y = 0;
    if (dir.lengthSq() < 0.001) dir.set(0, 0, -1);
    dir.normalize();
    const point = pos.clone().addScaledVector(dir, 1.6);
    this.raycaster.camera = cam;
    this.raycaster.set(new THREE.Vector3(point.x, 6, point.z), new THREE.Vector3(0, -1, 0));
    const hit = this.intersectSurfaces(this.raycaster);
    if (hit) point.copy(hit.point);
    point.y += 0.005;
    return this.palaceRoot.worldToLocal(point);
  }

  async addObject(input, { select = false } = {}) {
    const item = {
      query: String(input.query || input.asset?.name || 'object').slice(0, 120),
      asset: input.asset || {},
      vocab: input.vocab || null,
      room: ROOMS[input.room] ? input.room : this.roomId,
      transform: cleanTransform(input.transform),
    };

    const group = new THREE.Group();
    const model = await this.loadModel(item.asset);
    fitModel(model, this.baseSize(item));
    group.add(model);

    const label = makeLabel({
      english: item.query || item.asset?.name,
      hindi: item.vocab?.word,
      roman: item.vocab?.roman,
      gloss: item.vocab?.gloss,
    });
    label.userData.speak = item.vocab?.word || item.query || item.asset?.name || '';
    group.add(label);

    const transform = item.transform;
    group.position.fromArray(transform.position || this.defaultPoint().toArray());
    group.rotation.fromArray(transform.rotation || [0, 0, 0]);
    group.scale.setScalar(transform.scale);

    const record = {
      group, model, label, item, room: item.room,
      labelHeight: 0.2 + this.baseSize(item) * 0.62,
      ownedModel: Boolean(model.userData?.owned),
    };
    group.userData.record = record;
    this.records.push(record);
    this.objectRoot.add(group);
    this.syncRecord(record, { notify: false });
    this.refreshVisibility();

    if (select) this.select(record);
    return record;
  }

  syncRecord(record, { notify = true } = {}) {
    const s = record.group.scale;
    const sx = Math.max(0.001, s.x);
    const sy = Math.max(0.001, s.y);
    record.label.scale.set(0.62 / sx, 0.323 / sy, 1);
    record.label.position.set(0, record.labelHeight / sy, 0);
    record.item.transform = {
      position: record.group.position.toArray(),
      rotation: [record.group.rotation.x, record.group.rotation.y, record.group.rotation.z],
      scale: s.x,
    };
    if (notify) this.callbacks.onTransform?.(record);
  }

  select(record) {
    if (!record) return;
    this.selected = record;
    this.transform.attach(record.group);
    this.transform.enabled = !this.renderer.xr.isPresenting;
    this.transform.getHelper().visible = !this.renderer.xr.isPresenting;
    this.selectionRing.visible = true;
    if (this.renderer.xr.isPresenting) this.showXRTransformToolbar();
    this.setStatus(`${record.item.query || 'Object'} selected. Choose Move, Rotate, or Scale; squeeze to grab.`, 'ready');
    this.callbacks.onSelection?.(record);
  }

  deselect() {
    const had = Boolean(this.selected);
    this.selected = null;
    this.transform.detach();
    this.transform.getHelper().visible = false;
    this.selectionRing.visible = false;
    this.hideXRTransformToolbar();
    if (had) this.callbacks.onSelection?.(null);
  }

  selectMode(mode) {
    if (['translate', 'rotate', 'scale'].includes(mode)) {
      this.activeMode = mode;
      this.transform.setMode(mode);
      this.transform.enabled = !this.renderer.xr.isPresenting;
      if (!this.renderer.xr.isPresenting) this.transform.getHelper().visible = Boolean(this.selected);
      this.refreshXRTransformToolbar();
      this.setStatus(`Tool: ${mode}. Use the right stick to ${mode}; squeeze to grab.`, 'ready');
      this.callbacks.onMode?.(mode);
    }
  }

  scaleSelected(factor) {
    if (!this.selected) return null;
    const next = THREE.MathUtils.clamp(this.selected.group.scale.x * factor, 0.08, 12);
    this.selected.group.scale.setScalar(next);
    this.syncRecord(this.selected);
    return next;
  }

  rotateSelected(degrees) {
    if (!this.selected) return null;
    this.selected.group.rotation.y += THREE.MathUtils.degToRad(degrees);
    this.syncRecord(this.selected);
    return this.selected.group.rotation.y;
  }

  positionXRPanel(group, distance, heightOffset) {
    const camera = this.renderer.xr.getCamera();
    const position = new THREE.Vector3();
    const direction = new THREE.Vector3();
    camera.getWorldPosition(position);
    camera.getWorldDirection(direction);
    direction.y = 0;
    if (direction.lengthSq() < 0.001) direction.set(0, 0, -1);
    direction.normalize();
    group.position.copy(position).addScaledVector(direction, distance);
    group.position.y = position.y + heightOffset;
    group.lookAt(position.x, group.position.y, position.z);
  }

  showXRSearch() {
    if (!this.renderer.xr.isPresenting) return;
    this.hideSpatialResults();
    this.hideXRSearch();
    if (this.xrSearchLauncher) this.xrSearchLauncher.visible = false;

    const group = new THREE.Group();
    this.scene.add(group);
    const backing = new THREE.Mesh(
      new THREE.PlaneGeometry(1.74, 0.91),
      new THREE.MeshBasicMaterial({ color: '#071018', transparent: true, opacity: 0.96, side: THREE.DoubleSide }),
    );
    backing.position.z = -0.02;
    group.add(backing);

    const header = createWorldPanelMesh('SEARCH FREE MODELS', 1.48, 0.12, false, 38);
    header.position.set(0, 0.37, 0.02);
    group.add(header);

    this.xrSearchField = createWorldPanelMesh('', 1.48, 0.14, true, 34);
    this.xrSearchField.position.set(0, 0.20, 0.02);
    group.add(this.xrSearchField);
    this.updateXRSearchField();

    this.xrSearchTiles = [];
    const addKey = (label, key, x, y, width = 0.13) => {
      const tile = createWorldPanelMesh(label, width, 0.10, false, 38);
      tile.position.set(x, y, 0.025);
      tile.userData.key = key;
      group.add(tile);
      this.xrSearchTiles.push(tile);
    };
    const addRow = (keys, y) => {
      const keyWidth = 0.13;
      const gap = 0.016;
      const total = keys.length * keyWidth + (keys.length - 1) * gap;
      keys.forEach((key, index) => {
        addKey(key.toUpperCase(), key, -total / 2 + keyWidth / 2 + index * (keyWidth + gap), y);
      });
    };

    addRow('qwertyuiop'.split(''), 0.055);
    addRow('asdfghjkl'.split(''), -0.075);
    addRow('zxcvbnm'.split(''), -0.205);

    const actions = [
      ['SPACE', 'SPACE', 0.31],
      ['DEL', 'BACKSPACE', 0.16],
      ['CLEAR', 'CLEAR', 0.18],
      ['QUICK', 'QUICK', 0.23],
      [this.callbacks.canVoice?.() ? 'VOICE' : 'NO MIC', 'VOICE', 0.23],
      ['SEARCH', 'SEARCH', 0.26],
      ['HIDE', 'HIDE', 0.17],
    ];
    const actionGap = 0.012;
    const actionWidth = actions.reduce((sum, action) => sum + action[2], 0) + (actions.length - 1) * actionGap;
    let actionX = -actionWidth / 2;
    for (const [label, key, width] of actions) {
      addKey(label, key, actionX + width / 2, -0.36, width);
      actionX += width + actionGap;
    }

    this.xrSearchGroup = group;
    this.positionXRPanel(group, 1.2, -0.05);
    this.setStatus('Point at a key and press trigger. Choose Search when ready.', 'ready');
    this.panel.visible = false;
  }

  updateXRSearchField() {
    if (!this.xrSearchField) return;
    const text = this.xrSearchText || 'Tap keys to enter a search';
    drawWorldPanelMesh(this.xrSearchField, text.slice(-38), true, 34);
  }

  hideXRSearch() {
    if (this.xrSearchGroup) {
      this.disposeXRPanel(this.xrSearchGroup);
      this.scene.remove(this.xrSearchGroup);
    }
    this.xrSearchGroup = null;
    this.xrSearchTiles = [];
    this.xrSearchField = null;
    if (this.xrSearchLauncher) this.xrSearchLauncher.visible = true;
  }

  showXRSearchLauncher() {
    if (!this.renderer.xr.isPresenting) return;
    if (!this.xrSearchLauncher) {
      const group = new THREE.Group();
      const button = createWorldPanelMesh('OPEN SEARCH', 0.52, 0.14, false, 34);
      button.userData.key = 'OPEN_SEARCH';
      group.add(button);
      this.scene.add(group);
      this.xrSearchLauncher = group;
      this.xrSearchLauncherButton = button;
    }
    this.xrSearchLauncher.visible = true;
    this.updateXRSearchLauncherPose();
  }

  updateXRSearchLauncherPose() {
    if (this.xrSearchLauncher?.visible) this.positionXRPanel(this.xrSearchLauncher, 1.05, 0.48);
  }

  pickXRSearch(ray) {
    if (!this.xrSearchGroup) return false;
    const hit = ray.intersectObjects(this.xrSearchTiles, false)[0];
    if (!hit) return false;
    const key = hit.object.userData.key;
    if (key === 'SEARCH') {
      const query = this.xrSearchText.trim();
      if (!query) {
        this.setStatus('Type an object name first.', 'error');
        return true;
      }
      this.hideXRSearch();
      this.callbacks.onSearch?.(query);
    } else if (key === 'QUICK') {
      this.hideXRSearch();
      this.callbacks.onQuickPalette?.();
    } else if (key === 'VOICE') {
      if (this.callbacks.canVoice?.()) {
        this.hideXRSearch();
        this.callbacks.onVoiceToggle?.();
      } else {
        this.setStatus('Voice recognition is unavailable. Use the keyboard or Quick add.', 'error');
      }
    } else if (key === 'HIDE') {
      this.hideXRSearch();
    } else if (key === 'CLEAR') {
      this.xrSearchText = '';
      this.updateXRSearchField();
    } else if (key === 'BACKSPACE') {
      this.xrSearchText = this.xrSearchText.slice(0, -1);
      this.updateXRSearchField();
    } else if (key === 'SPACE') {
      if (this.xrSearchText.length < 48) this.xrSearchText += ' ';
      this.updateXRSearchField();
    } else {
      if (this.xrSearchText.length < 48) this.xrSearchText += key;
      this.updateXRSearchField();
    }
    return true;
  }

  pickXRSearchLauncher(ray) {
    if (!this.xrSearchLauncher?.visible) return false;
    const hit = ray.intersectObject(this.xrSearchLauncherButton, false)[0];
    if (!hit) return false;
    this.showXRSearch();
    return true;
  }

  showXRTransformToolbar() {
    this.hideXRTransformToolbar();
    if (!this.renderer.xr.isPresenting || !this.selected) return;
    const group = new THREE.Group();
    const backing = new THREE.Mesh(
      new THREE.PlaneGeometry(1.02, 0.22),
      new THREE.MeshBasicMaterial({ color: '#071018', transparent: true, opacity: 0.92, side: THREE.DoubleSide }),
    );
    backing.position.z = -0.02;
    group.add(backing);
    this.xrToolTiles = [];
    const modes = [
      ['MOVE', 'translate'],
      ['ROTATE', 'rotate'],
      ['SCALE', 'scale'],
    ];
    modes.forEach(([label, mode], index) => {
      const tile = createWorldPanelMesh(label, 0.30, 0.15, mode === this.activeMode, 34);
      tile.position.set((index - 1) * 0.32, 0, 0.025);
      tile.userData.mode = mode;
      group.add(tile);
      this.xrToolTiles.push(tile);
    });
    this.scene.add(group);
    this.xrToolGroup = group;
    this.updateXRTransformToolbarPose();
  }

  updateXRTransformToolbarPose() {
    if (!this.xrToolGroup || !this.selected) return;
    const cameraPosition = new THREE.Vector3();
    this.renderer.xr.getCamera().getWorldPosition(cameraPosition);
    const objectPosition = this.selected.group.getWorldPosition(new THREE.Vector3());
    this.xrToolGroup.position.copy(objectPosition).add(new THREE.Vector3(0, 0.55, 0));
    this.xrToolGroup.lookAt(cameraPosition.x, this.xrToolGroup.position.y, cameraPosition.z);
  }

  refreshXRTransformToolbar() {
    for (const tile of this.xrToolTiles) {
      drawWorldPanelMesh(tile, tile.userData.mode.toUpperCase(), tile.userData.mode === this.activeMode, 34);
    }
  }

  pickXRTransformToolbar(ray) {
    if (!this.xrToolGroup) return false;
    const hit = ray.intersectObjects(this.xrToolTiles, false)[0];
    if (!hit) return false;
    this.selectMode(hit.object.userData.mode);
    return true;
  }

  hideXRTransformToolbar() {
    if (this.xrToolGroup) {
      this.disposeXRPanel(this.xrToolGroup);
      this.scene.remove(this.xrToolGroup);
    }
    this.xrToolGroup = null;
    this.xrToolTiles = [];
  }

  disposeXRPanel(group) {
    group.traverse((child) => {
      if (!child.isMesh) return;
      child.geometry.dispose();
      child.material.map?.dispose();
      child.material.dispose();
    });
  }

  disposeRecordResources(record) {
    // Labels and procedural stand-ins own their GPU resources. glTF clones share
    // cached geometry/materials and must be left alone.
    record.label?.userData?.dispose?.();
    if (record.ownedModel) {
      record.model.traverse((child) => {
        if (child.geometry) child.geometry.dispose();
        if (child.material) {
          if (Array.isArray(child.material)) child.material.forEach((m) => m.dispose());
          else child.material.dispose();
        }
      });
    }
  }

  removeRecord(record) {
    if (!record) return null;
    if (this.selected === record) this.deselect();
    this.records = this.records.filter((r) => r !== record);
    this.objectRoot.remove(record.group);
    this.disposeRecordResources(record);
    this.callbacks.onDelete?.(record);
    return record;
  }

  lastRecord() {
    for (let i = this.records.length - 1; i >= 0; i--) {
      if (this.records[i].room === this.roomId) return this.records[i];
    }
    return null;
  }

  deleteSelected() {
    if (!this.selected) return null;
    const record = this.removeRecord(this.selected);
    this.setStatus('Object deleted.', 'ready');
    return record;
  }

  clearCurrentRoom() {
    const doomed = this.records.filter((r) => r.room === this.roomId);
    this.deselect();
    for (const record of doomed) this.removeRecord(record);
    this.setStatus('Room cleared.', 'ready');
    return doomed.length;
  }

  // ---------- placement ----------

  updatePlacementFromRay(ray) {
    if (!this.placement) return false;
    const hit = this.intersectSurfaces(ray);
    if (!hit) return false;
    const local = this.palaceRoot.worldToLocal(hit.point.clone());
    this.placement.group.position.copy(local);
    this.reticle.position.copy(hit.point).add(new THREE.Vector3(0, 0.008, 0));
    return true;
  }

  async beginPlacement(candidate) {
    this.cancelPlacement();
    const token = ++this.placementToken;
    const ghost = new THREE.Group();
    const model = await this.loadModel(candidate.asset);
    if (token !== this.placementToken) {
      if (model.userData?.owned) {
        model.traverse((child) => {
          if (child.geometry) child.geometry.dispose();
          if (child.material) {
            if (Array.isArray(child.material)) child.material.forEach((m) => m.dispose());
            else child.material.dispose();
          }
        });
      }
      return;
    }
    fitModel(model, this.baseSize(candidate));
    const ghostMaterials = [];
    model.traverse((child) => {
      if (!child.isMesh) return;
      const ghostify = (m) => {
        const clone = m.clone();
        clone.transparent = true;
        clone.opacity = 0.55;
        clone.depthWrite = false;
        ghostMaterials.push(clone);
        return clone;
      };
      child.material = Array.isArray(child.material)
        ? child.material.map(ghostify)
        : ghostify(child.material);
    });
    ghost.add(model);
    ghost.position.copy(this.defaultPoint());
    this.palaceRoot.add(ghost);
    this.placement = {
      candidate: { ...candidate },
      group: ghost,
      materials: ghostMaterials,
      ownedModel: Boolean(model.userData?.owned),
    };
    this.reticle.visible = true;
    if (!this.renderer.xr.isPresenting) this.updatePlacementFromPointer();
    this.setStatus('Move the pointer to choose a spot, then click (or trigger) to place. Esc cancels.', 'busy');
  }

  cleanupGhost() {
    if (!this.placement) return;
    this.placementToken++;
    this.palaceRoot.remove(this.placement.group);
    for (const material of this.placement.materials || []) material.dispose();
    if (this.placement.ownedModel) {
      this.placement.group.traverse((child) => { if (child.geometry) child.geometry.dispose(); });
    }
    this.placement = null;
    this.reticle.visible = false;
  }

  cancelPlacement() {
    this.cleanupGhost();
  }

  updatePlacementFromPointer() {
    if (!this.placement) return;
    this.raycaster.camera = this.camera;
    this.updateRayFromPointer();
    this.updatePlacementFromRay(this.raycaster);
  }

  async confirmPlacement() {
    if (!this.placement) return null;
    const { candidate, group } = this.placement;
    const transform = {
      position: group.position.toArray(),
      rotation: [0, 0, 0],
      scale: 1,
    };
    this.cleanupGhost();
    const record = await this.addObject({ ...candidate, transform }, { select: true });
    this.callbacks.onPlace?.(record);
    this.setStatus(`${record.item.query || 'Object'} placed.`, 'ready');
    return record;
  }

  // ---------- spatial results (XR picker) ----------

  async showSpatialResults(results, onPick) {
    this.hideSpatialResults();
    if (!this.renderer.xr.isPresenting) return;
    const group = new THREE.Group();
    this.scene.add(group);
    const cam = this.renderer.xr.getCamera();
    const pos = new THREE.Vector3();
    cam.getWorldPosition(pos);
    const dir = new THREE.Vector3();
    cam.getWorldDirection(dir);
    dir.y = 0;
    if (dir.lengthSq() < 0.001) dir.set(0, 0, -1);
    dir.normalize();
    group.position.copy(pos).addScaledVector(dir, 1.25);
    group.position.y = pos.y - 0.04;
    group.lookAt(pos.x, group.position.y, pos.z);

    const cols = 3;
    const width = 0.42;
    const height = 0.54;
    const gapX = 0.06;
    const gapY = 0.08;
    const totalW = cols * width + (cols - 1) * gapX;
    const rows = Math.ceil(results.slice(0, 6).length / cols);

    results.slice(0, 6).forEach((result, i) => {
      const col = i % cols;
      const row = Math.floor(i / cols);
      const x = -totalW / 2 + width / 2 + col * (width + gapX);
      const y = ((rows - 1) / 2 - row) * (height + gapY);
      const mesh = new THREE.Mesh(
        new THREE.PlaneGeometry(width, height),
        new THREE.MeshBasicMaterial({ color: '#111a22' }),
      );
      mesh.position.set(x, y, 0);
      mesh.userData.result = result;
      group.add(mesh);
      this.spatialTiles.push(mesh);
      this.paintSpatialCard(mesh, result).catch(() => {});
    });

    this.spatialGroup = group;
    this.spatialPick = onPick;
    this.setStatus('Point at a result and press the trigger to pick it up.', 'ready');
  }

  async paintSpatialCard(mesh, result) {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 656;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#0b131b';
    ctx.fillRect(0, 0, 512, 656);
    ctx.fillStyle = 'rgba(55, 230, 196, 0.12)';
    ctx.fillRect(0, 0, 512, 430);

    let image = null;
    try { image = await loadImage(thumbUrl(result.thumb)); } catch { /* no thumb */ }
    if (image) {
      const scale = Math.min(512 / image.width, 430 / image.height);
      const w = image.width * scale;
      const h = image.height * scale;
      ctx.drawImage(image, (512 - w) / 2, (430 - h) / 2, w, h);
    } else {
      ctx.fillStyle = 'rgba(55, 230, 196, 0.5)';
      ctx.font = '700 120px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText((result.name || '?').slice(0, 1).toUpperCase(), 256, 270);
    }

    ctx.textAlign = 'left';
    ctx.fillStyle = '#e9f6ff';
    ctx.font = '600 30px system-ui, sans-serif';
    const words = String(result.name || 'Object').split(' ');
    const lines = [];
    let line = '';
    for (const word of words) {
      if ((line + ' ' + word).trim().length > 26 && line) { lines.push(line.trim()); line = word; }
      else line += ' ' + word;
    }
    if (line.trim()) lines.push(line.trim());
    lines.slice(0, 2).forEach((text, i) => ctx.fillText(text, 24, 480 + i * 36, 464));

    ctx.fillStyle = '#8ff2dd';
    ctx.font = '500 22px "SF Mono", ui-monospace, monospace';
    ctx.fillText(`${result.license || 'free'} · ${result.providerLabel || result.provider || ''}`, 24, 586, 464);
    ctx.fillStyle = 'rgba(143, 166, 179, 0.8)';
    ctx.font = '500 20px "SF Mono", ui-monospace, monospace';
    ctx.fillText('POINT + TRIGGER TO PICK UP', 24, 626, 464);

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    mesh.material.dispose();
    mesh.material = new THREE.MeshBasicMaterial({ map: texture });
    mesh.userData.texture = texture;
  }

  hideSpatialResults() {
    if (this.spatialGroup) {
      this.scene.remove(this.spatialGroup);
      for (const tile of this.spatialTiles) {
        tile.material?.map?.dispose();
        tile.material?.dispose();
        tile.geometry?.dispose();
      }
    }
    this.spatialGroup = null;
    this.spatialTiles = [];
    this.spatialPick = null;
  }

  // ---------- input ----------

  bindPointer() {
    const canvas = this.renderer.domElement;
    canvas.addEventListener('pointermove', (event) => {
      this.updatePointer(event);
      if (this.placement) this.updatePlacementFromPointer();
    });
    canvas.addEventListener('pointerdown', (event) => {
      this.down = { x: event.clientX, y: event.clientY };
    });
    canvas.addEventListener('pointerup', (event) => {
      if (!this.down) return;
      const moved = Math.hypot(event.clientX - this.down.x, event.clientY - this.down.y);
      this.down = null;
      if (moved > 6 || this.transform.dragging) return;
      this.updatePointer(event);
      this.handleClick();
    });
    canvas.addEventListener('wheel', (event) => {
      if (!this.selected || this.renderer.xr.isPresenting) return;
      if (!event.altKey) return;
      event.preventDefault();
      this.scaleSelected(event.deltaY > 0 ? 0.92 : 1.08);
    }, { passive: false });
  }

  updatePointer(event) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
  }

  updateRayFromPointer() {
    this.raycaster.camera = this.camera;
    this.raycaster.setFromCamera(this.pointer, this.camera);
  }

  intersectSurfaces(raycaster) {
    if (!this.room) return null;
    const hits = raycaster.intersectObjects(this.room.surfaces, false);
    return hits[0] || null;
  }

  currentGroups() {
    return this.records.filter((r) => r.room === this.roomId).map((r) => r.group);
  }

  pickRecord(raycaster) {
    const hits = raycaster.intersectObjects(this.currentGroups(), true);
    for (const hit of hits) {
      let node = hit.object;
      while (node && !node.userData.record) node = node.parent;
      if (node?.userData.record) return node.userData.record;
    }
    return null;
  }

  pickLabel(raycaster) {
    const labels = this.records.filter((r) => r.room === this.roomId).map((r) => r.label);
    if (!labels.length) return null;
    raycaster.camera = this.renderer.xr.isPresenting ? this.renderer.xr.getCamera() : this.camera;
    const hits = raycaster.intersectObjects(labels, false);
    for (const hit of hits) {
      if (hit.object.isSprite && hit.object.userData.speak) return hit.object;
    }
    return null;
  }

  pickSpatial(raycaster) {
    if (!this.spatialTiles.length) return null;
    const hits = raycaster.intersectObjects(this.spatialTiles, false);
    return hits[0]?.object || null;
  }

  pickSpatialAndDispatch(raycaster) {
    const tile = this.pickSpatial(raycaster);
    if (!tile?.userData.result) return false;
    const result = tile.userData.result;
    // Capture the callback before hiding, because hide clears it.
    const pick = this.spatialPick;
    this.hideSpatialResults();
    pick?.(result);
    return true;
  }

  handleClick() {
    if (this.placement) {
      this.confirmPlacement();
      return;
    }
    this.updateRayFromPointer();
    if (this.pickSpatialAndDispatch(this.raycaster)) return;
    const label = this.pickLabel(this.raycaster);
    if (label) {
      this.callbacks.onSpeak?.(label.userData.speak, 'label');
      return;
    }
    const record = this.pickRecord(this.raycaster);
    if (record) {
      this.select(record);
      return;
    }
    this.deselect();
  }

  // ---------- XR ----------

  setupXR() {
    const slot = document.getElementById('vr-slot');
    if (slot) slot.appendChild(VRButton.createButton(this.renderer));

    this.renderer.xr.addEventListener('sessionstart', () => {
      this.hideSpatialResults();
      this.controls.enabled = false;
      this.transform.enabled = false;
      this.transform.getHelper().visible = false;
      // A slate background makes "nothing rendered" distinguishable from the
      // near-black room palette while the room aligns.
      this.scene.background.set('#26343d');
      this.xrHeightOffset = 0;
      this.pendingAlign = true;
      this.tryAlignRoom();
      this.showXRSearchLauncher();
      this.setStatus('Use the floating Search panel. Left stick walks; squeeze to grab and scale with both hands.', 'ready');
      this.callbacks.onSessionStart?.();
    });
    this.renderer.xr.addEventListener('sessionend', () => {
      this.pendingAlign = false;
      this.xrHeightOffset = 0;
      this.hideSpatialResults();
      this.hideXRSearch();
      this.hideXRTransformToolbar();
      if (this.xrSearchLauncher) {
        this.disposeXRPanel(this.xrSearchLauncher);
        this.xrSearchLauncher.removeFromParent();
      }
      this.xrSearchLauncher = null;
      this.xrSearchLauncherButton = null;
      this.grabs.clear();
      this.grabbed = null;
      this.twoHandGrab = null;
      this.controls.enabled = true;
      this.transform.enabled = true;
      this.scene.background.set(BG[this.roomId] || BG.kitchen);
      this.resetView();
      if (this.selected) {
        this.transform.attach(this.selected.group);
        this.transform.getHelper().visible = true;
      }
      this.setStatus('Back on desktop.', 'ready');
    });

    for (let i = 0; i < 2; i++) {
      const controller = this.renderer.xr.getController(i);
      controller.addEventListener('selectstart', (event) => this.onSelectStart(event));
      controller.addEventListener('selectend', () => this.onSelectEnd());
      controller.addEventListener('squeezestart', (event) => this.onSqueezeStart(event));
      controller.addEventListener('squeezeend', (event) => this.onSqueezeEnd(event.target));
      const geometry = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, -1),
      ]);
      const line = new THREE.Line(geometry, new THREE.LineBasicMaterial({
        color: ACCENT, transparent: true, opacity: 0.5,
      }));
      line.scale.z = 0.8;
      controller.add(line);
      this.scene.add(controller);
    }
  }

  controllerRay(controller) {
    const matrix = new THREE.Matrix4().identity().extractRotation(controller.matrixWorld);
    this.raycaster.camera = this.renderer.xr.getCamera();
    this.raycaster.ray.origin.setFromMatrixPosition(controller.matrixWorld);
    this.raycaster.ray.direction.set(0, 0, -1).applyMatrix4(matrix);
    return this.raycaster;
  }

  onSelectStart(event) {
    const controller = event.target;
    const ray = this.controllerRay(controller);

    if (this.pickXRSearch(ray)) return;
    if (this.pickXRSearchLauncher(ray)) return;
    if (this.pickXRTransformToolbar(ray)) return;
    if (this.pickSpatialAndDispatch(ray)) return;

    if (this.placement) {
      if (this.intersectSurfaces(ray)) {
        this.updatePlacementFromRay(ray);
        this.confirmPlacement();
        return;
      }
    }

    const label = this.pickLabel(ray);
    if (label) {
      this.callbacks.onSpeak?.(label.userData.speak, 'label');
      return;
    }

    const record = this.pickRecord(ray);
    if (record) {
      this.select(record);
      this.setStatus('Selected. Use the Move, Rotate, or Scale tool; squeeze to grab.', 'ready');
      return;
    }

    if (this.callbacks.canVoice?.() === false) {
      this.showXRSearch();
      return;
    }

    this.voiceController = controller;
    this.callbacks.onSelectStart?.(controller);
  }

  onSelectEnd() {
    if (this.voiceController) {
      this.voiceController = null;
      this.callbacks.onSelectEnd?.();
    }
  }

  onSqueezeStart(event) {
    const controller = event.target;
    if (this.grabs.has(controller)) return;
    const ray = this.controllerRay(controller);
    const record = this.pickRecord(ray);
    if (!record) return;
    const existing = this.grabs.values().next().value;
    if (existing && existing.record !== record) {
      this.setStatus('Release the first object before grabbing another.', 'error');
      return;
    }
    this.select(record);

    const grab = { record, controller, distance: 0 };
    this.grabs.set(controller, grab);
    const pos = new THREE.Vector3();
    record.group.getWorldPosition(pos);
    grab.distance = Math.max(0.4, ray.ray.origin.distanceTo(pos));
    this.grabbed = grab;

    if (this.grabs.size === 2) {
      const controllers = Array.from(this.grabs.keys());
      const first = controllers[0].getWorldPosition(new THREE.Vector3());
      const second = controllers[1].getWorldPosition(new THREE.Vector3());
      const midpoint = first.clone().add(second).multiplyScalar(0.5);
      this.twoHandGrab = {
        record,
        controllers,
        distance: Math.max(0.02, first.distanceTo(second)),
        scale: record.group.scale.x,
        midpoint,
        position: record.group.getWorldPosition(new THREE.Vector3()),
      };
      this.setStatus('Two-hand grab: move your hands apart to scale up, together to scale down.', 'busy');
    } else {
      this.setStatus('Grabbed. Squeeze with the other controller to scale with both hands.', 'busy');
    }
  }

  onSqueezeEnd(controller) {
    const released = this.grabs.get(controller);
    if (!released) return;
    this.grabs.delete(controller);
    this.twoHandGrab = null;
    if (!this.grabs.size) {
      this.grabbed = null;
      this.setStatus('Dropped.', 'ready');
      return;
    }

    const [remainingController, remaining] = this.grabs.entries().next().value;
    const ray = this.controllerRay(remainingController);
    const position = remaining.record.group.getWorldPosition(new THREE.Vector3());
    remaining.distance = Math.max(0.4, ray.ray.origin.distanceTo(position));
    this.grabbed = remaining;
    this.setStatus('One hand still grabbing. Squeeze the other controller to scale.', 'busy');
  }

  updateTwoHandGrab() {
    const grab = this.twoHandGrab;
    if (!grab) return;
    const first = grab.controllers[0].getWorldPosition(new THREE.Vector3());
    const second = grab.controllers[1].getWorldPosition(new THREE.Vector3());
    const distance = Math.max(0.02, first.distanceTo(second));
    const midpoint = first.clone().add(second).multiplyScalar(0.5);
    const scale = THREE.MathUtils.clamp(grab.scale * (distance / grab.distance), 0.08, 12);
    const position = grab.position.clone().add(midpoint.sub(grab.midpoint));
    grab.record.group.scale.setScalar(scale);
    grab.record.group.position.copy(this.objectRoot.worldToLocal(position));
    this.syncRecord(grab.record);
  }

  xrGamepad(hand) {
    const session = this.renderer.xr.getSession();
    if (session) {
      const source = Array.from(session.inputSources || []).find((s) => s.handedness === hand);
      if (source?.gamepad) return source.gamepad;
    }
    const index = hand === 'left' ? 0 : 1;
    return this.renderer.xr.getController(index)?.gamepad || null;
  }

  readStick(gamepad) {
    const axes = gamepad?.axes || [];
    let x = axes[2];
    let y = axes[3];
    if (!Number.isFinite(x) || !Number.isFinite(y)) {
      x = axes[0] ?? 0;
      y = axes[1] ?? 0;
    }
    const dead = (value) => (Math.abs(value) < 0.18 ? 0 : value);
    return { x: dead(Number(x) || 0), y: dead(Number(y) || 0) };
  }

  walk(x, y, dt, speed = this.walkSpeed) {
    if (!x && !y) return;
    const cam = this.renderer.xr.isPresenting ? this.renderer.xr.getCamera() : this.camera;
    const forward = new THREE.Vector3();
    cam.getWorldDirection(forward);
    forward.y = 0;
    if (forward.lengthSq() < 0.0001) forward.set(0, 0, -1);
    forward.normalize();
    const right = new THREE.Vector3().crossVectors(forward, new THREE.Vector3(0, 1, 0)).normalize();
    const move = new THREE.Vector3()
      .addScaledVector(forward, -y)
      .addScaledVector(right, x);
    if (move.lengthSq() > 1) move.normalize();
    this.palaceRoot.position.addScaledVector(move, -speed * dt);
  }

  updateLocomotion(dt) {
    const stick = this.readStick(this.xrGamepad('left'));
    this.walk(stick.x, stick.y, dt);
  }

  updateVerticalLocomotion(dt) {
    const buttons = this.xrGamepad('left')?.buttons;
    const lower = Boolean(buttons?.[4]?.pressed);
    const raise = Boolean(buttons?.[5]?.pressed);
    const direction = Number(raise) - Number(lower);
    if (!direction) return;

    this.xrHeightOffset = THREE.MathUtils.clamp(
      this.xrHeightOffset - direction * 1.2 * dt,
      -4.35,
      1.4,
    );
    this.palaceRoot.position.y = this.xrHeightOffset;
  }

  updateXRControls(dt) {
    if (!this.renderer.xr.isPresenting) return;

    if (this.pendingAlign) this.tryAlignRoom();
    if (this.xrSearchGroup) this.positionXRPanel(this.xrSearchGroup, 1.2, -0.05);
    this.updateXRSearchLauncherPose();
    this.updateXRTransformToolbarPose();

    if (this.placement) {
      const controller = this.renderer.xr.getController(0);
      if (controller) this.updatePlacementFromRay(this.controllerRay(controller));
    }

    if (this.twoHandGrab) {
      this.updateTwoHandGrab();
    } else if (this.grabbed) {
      const ray = this.controllerRay(this.grabbed.controller);
      const point = ray.ray.origin.clone().addScaledVector(ray.ray.direction, this.grabbed.distance);
      this.grabbed.record.group.position.copy(this.palaceRoot.worldToLocal(point));
      this.syncRecord(this.grabbed.record);
    }

    // Left stick walks. This runs even while an object is selected.
    this.updateLocomotion(dt);
    this.updateVerticalLocomotion(dt);

    if (!this.selected || this.twoHandGrab) return;
    const stick = this.readStick(this.xrGamepad('right'));
    if (this.activeMode === 'translate' && (Math.abs(stick.x) > 0 || Math.abs(stick.y) > 0)) {
      const forward = new THREE.Vector3();
      this.renderer.xr.getCamera().getWorldDirection(forward);
      forward.y = 0;
      if (forward.lengthSq() < 0.001) forward.set(0, 0, -1);
      forward.normalize();
      const right = new THREE.Vector3().crossVectors(forward, new THREE.Vector3(0, 1, 0)).normalize();
      const movement = new THREE.Vector3()
        .addScaledVector(right, stick.x)
        .addScaledVector(forward, -stick.y);
      if (movement.lengthSq() > 1) movement.normalize();
      const position = this.selected.group.getWorldPosition(new THREE.Vector3())
        .addScaledVector(movement, dt * 1.2);
      this.selected.group.position.copy(this.objectRoot.worldToLocal(position));
      this.syncRecord(this.selected);
    } else if (this.activeMode === 'rotate' && Math.abs(stick.x) > 0) {
      this.selected.group.rotation.y += stick.x * dt * 2.2;
      this.syncRecord(this.selected);
    }
    if (this.activeMode === 'scale' && Math.abs(stick.y) > 0) {
      this.scaleSelected(1 - stick.y * dt * 1.8);
    }
  }

  // ---------- status panel ----------

  buildStatusPanel() {
    this.panelCanvas = document.createElement('canvas');
    this.panelCanvas.width = 1024;
    this.panelCanvas.height = 384;
    this.panelTexture = new THREE.CanvasTexture(this.panelCanvas);
    this.panelTexture.colorSpace = THREE.SRGBColorSpace;
    this.panelMaterial = new THREE.MeshBasicMaterial({ map: this.panelTexture, transparent: true });
    this.panel = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.41), this.panelMaterial);
    this.panel.visible = false;
    this.scene.add(this.panel);
  }

  setStatus(message, tone = 'ready') {
    this.statusMessage = message;
    this.statusTone = tone;
    if (!this.renderer.xr.isPresenting) return;
    clearTimeout(this.statusTimer);
    if (this.xrSearchGroup) {
      this.panel.visible = false;
      return;
    }
    const ctx = this.panelCanvas.getContext('2d');
    const { width: w, height: h } = this.panelCanvas;
    ctx.clearRect(0, 0, w, h);
    const accent = tone === 'listening' ? '#ffcf6b' : tone === 'error' ? '#ff7a6b' : tone === 'busy' ? '#8fd8ff' : '#37e6c4';
    ctx.fillStyle = 'rgba(7, 12, 18, 0.92)';
    ctx.beginPath();
    ctx.roundRect(8, 8, w - 16, h - 16, 46);
    ctx.fill();
    ctx.strokeStyle = accent;
    ctx.lineWidth = 6;
    ctx.stroke();
    ctx.fillStyle = '#e9f6ff';
    ctx.font = '500 38px system-ui, sans-serif';
    const words = String(message || '').split(' ');
    const lines = [];
    let line = '';
    for (const word of words) {
      if ((line + ' ' + word).trim().length > 44 && line) { lines.push(line.trim()); line = word; }
      else line += ' ' + word;
    }
    if (line.trim()) lines.push(line.trim());
    lines.slice(0, 3).forEach((text, i) => ctx.fillText(text, 44, 110 + i * 50, w - 88));
    ctx.fillStyle = accent;
    ctx.font = '600 26px "SF Mono", ui-monospace, monospace';
    ctx.fillText(`${ROOMS[this.roomId]?.label || ''}  ·  ${this.selected ? 'SELECTED' : 'READY'}`, 44, h - 44);
    this.panelTexture.needsUpdate = true;

    const pos = this.headWorldPosition();
    if (!Number.isFinite(pos.x)) return;
    const cam = this.renderer.xr.getCamera();
    const dir = new THREE.Vector3();
    cam.getWorldDirection(dir);
    dir.y = 0;
    if (dir.lengthSq() < 0.001) dir.set(0, 0, -1);
    dir.normalize();
    this.panel.position.copy(pos).addScaledVector(dir, 1.15);
    this.panel.position.y = pos.y - 0.28;
    this.panel.lookAt(pos.x, this.panel.position.y, pos.z);
    this.panel.visible = true;
    this.statusTimer = setTimeout(() => { this.panel.visible = false; }, 7000);
  }

  // ---------- render ----------

  resize() {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
  }

  tick(timeMs) {
    const now = (timeMs || 0) / 1000;
    const dt = Math.min(0.05, now - (this.lastFrame || now));
    this.lastFrame = now;

    if (this.controls.enabled) this.controls.update();
    this.updateXRControls(dt);

    if (this.selected?.group) {
      const world = new THREE.Vector3();
      this.selected.group.getWorldPosition(world);
      this.selectionRing.position.set(world.x, world.y + 0.012, world.z);
      this.selectionRing.scale.setScalar(this.selected.group.scale.x);
    }

    this.renderer.render(this.scene, this.camera);
  }
}

export { ROOMS, ROOM_ORDER };
