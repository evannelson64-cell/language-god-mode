import test from 'node:test';
import assert from 'node:assert/strict';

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
