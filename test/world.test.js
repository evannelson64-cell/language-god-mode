import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';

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
