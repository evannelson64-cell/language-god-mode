import test from 'node:test';
import assert from 'node:assert/strict';
import { Group, Vector3 } from 'three';

import { World } from '../public/src/world.js';

test('reads gamepads from array-like XR input source collections', () => {
  const gamepad = { buttons: [] };
  const inputSource = { handedness: 'left', gamepad };
  const world = {
    renderer: {
      xr: {
        getSession: () => ({ inputSources: { 0: inputSource, length: 1 } }),
      },
    },
  };

  assert.equal(World.prototype.xrGamepad.call(world, 'left'), gamepad);
});

test('scales and translates an object from a two-hand grab', () => {
  const first = { getWorldPosition: (target) => target.set(0, 0, 0) };
  const second = { getWorldPosition: (target) => target.set(2, 0, 0) };
  const group = {
    scale: {
      x: 1,
      setScalar(value) { this.x = value; },
    },
    position: { copy(value) { this.value = value.clone(); } },
  };
  const record = { group };
  const world = {
    twoHandGrab: {
      record,
      controllers: [first, second],
      distance: 1,
      scale: 1,
      midpoint: new Vector3(0, 0, 0),
      position: new Vector3(0, 1, 0),
    },
    objectRoot: { worldToLocal: (position) => position },
    syncRecord() {},
  };

  World.prototype.updateTwoHandGrab.call(world);

  assert.equal(group.scale.x, 2);
  assert.deepEqual(group.position.value.toArray(), [1, 1, 0]);
});

test('prepares for a new search by cancelling the old ghost and selection', () => {
  const ghost = new Group();
  const palaceRoot = new Group();
  palaceRoot.add(ghost);
  const world = {
    placementToken: 0,
    placement: { group: ghost, materials: [], ownedModel: false },
    palaceRoot,
    reticle: { visible: true },
    selected: {},
    transform: { detach() {}, getHelper: () => ({ visible: true }) },
    selectionRing: { visible: true },
    renderer: { xr: { isPresenting: false } },
    callbacks: {},
    xrToolGroup: null,
    xrToolTiles: [],
    scene: new Group(),
    cancelPlacement() { World.prototype.cancelPlacement.call(this); },
    deselect() { World.prototype.deselect.call(this); },
    hideXRTransformToolbar() { World.prototype.hideXRTransformToolbar.call(this); },
    cleanupGhost() { World.prototype.cleanupGhost.call(this); },
  };

  World.prototype.prepareForSearch.call(world);

  assert.equal(world.placement, null);
  assert.equal(world.selected, null);
  assert.equal(world.reticle.visible, false);
  assert.equal(palaceRoot.children.includes(ghost), false);
});

test('the second grip joins the selected object without aiming at it', () => {
  const first = {
    getWorldPosition: (target) => target.set(-0.5, 1, 0),
  };
  const second = {
    getWorldPosition: (target) => target.set(0.5, 1, 0),
  };
  const record = {
    room: 'kitchen',
    group: {
      scale: { x: 1, setScalar(value) { this.x = value; } },
      getWorldPosition: (target) => target.set(0, 1, -1),
    },
  };
  const world = {
    roomId: 'kitchen',
    selected: record,
    grabs: new Map(),
    controllerRay: (controller) => ({
      ray: { origin: controller.getWorldPosition(new Vector3()) },
    }),
    pickRecord: () => null,
    select() {},
    setStatus() {},
    beginXRGrab(controller, grabbedRecord, ray) {
      World.prototype.beginXRGrab.call(this, controller, grabbedRecord, ray);
    },
  };

  World.prototype.onSqueezeStart.call(world, { target: first });
  World.prototype.onSqueezeStart.call(world, { target: second });

  assert.equal(world.twoHandGrab.record, record);
  assert.deepEqual(world.twoHandGrab.controllers, [first, second]);
});

test('voice button starts on trigger press and stops only on that trigger release', () => {
  const controller = {};
  const otherController = {};
  const button = {};
  let starts = 0;
  let stops = 0;
  const world = {
    xrVoiceButton: { children: [button] },
    callbacks: {
      canVoice: () => true,
      onSelectStart: () => { starts++; },
      onSelectEnd: () => { stops++; },
    },
  };
  const ray = { intersectObject: (target) => target === button ? [{}] : [] };

  assert.equal(World.prototype.pickXRVoiceButton.call(world, ray, controller), true);
  World.prototype.onSelectEnd.call(world, { target: otherController });
  assert.equal(stops, 0);
  World.prototype.onSelectEnd.call(world, { target: controller });

  assert.equal(starts, 1);
  assert.equal(stops, 1);
});

test('trigger on empty space still starts push-to-talk', () => {
  const controller = {};
  let starts = 0;
  const world = {
    controllerRay: () => ({}),
    pickXRVoiceButton: () => false,
    pickXRTransformToolbar: () => false,
    pickSpatialAndDispatch: () => false,
    placement: null,
    pickLabel: () => null,
    pickRecord: () => null,
    callbacks: {
      canVoice: () => true,
      onSelectStart: () => { starts++; },
    },
  };

  World.prototype.onSelectStart.call(world, { target: controller });

  assert.equal(world.voiceController, controller);
  assert.equal(starts, 1);
});

test('right stick translates, rotates, and scales the selected object by tool mode', () => {
  const group = new Group();
  const world = {
    selected: { group },
    twoHandGrab: null,
    objectRoot: new Group(),
    renderer: {
      xr: {
        getCamera: () => ({ getWorldDirection: (target) => target.set(0, 0, -1) }),
      },
    },
    syncRecord() {},
    scaleSelected(factor) {
      group.scale.multiplyScalar(factor);
    },
  };

  world.activeMode = 'translate';
  World.prototype.applyXRTransformInput.call(world, 0.1, { x: 0.5, y: 0 }, 1);
  assert.ok(group.position.x > 0);
  assert.ok(Math.abs(group.position.y - 0.09) < 1e-10);

  world.activeMode = 'rotate';
  World.prototype.applyXRTransformInput.call(world, 0.1, { x: 1, y: -0.5 }, 0);
  assert.ok(group.rotation.y > 0);
  assert.ok(group.rotation.x > 0);

  world.activeMode = 'scale';
  World.prototype.applyXRTransformInput.call(world, 0.1, { x: 0, y: -1 }, 0);
  assert.ok(group.scale.x > 1);
});
