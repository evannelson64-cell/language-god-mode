import test from 'node:test';
import assert from 'node:assert/strict';

import { parseFallback, normalizeOps } from '../server/intent.js';

test('place command extracts object and destination', () => {
  const { ops } = parseFallback('put a red apple on the table');
  assert.equal(ops.length, 1);
  assert.equal(ops[0].op, 'place');
  assert.equal(ops[0].query, 'red apple');
  assert.equal(ops[0].at, 'table');
});

test('place command without a destination', () => {
  const { ops } = parseFallback('add a wooden chair');
  assert.equal(ops[0].query, 'wooden chair');
  assert.equal(ops[0].at, 'current');
});

test('structural commands map to one op', () => {
  assert.equal(parseFallback('next').ops[0].op, 'next_locus');
  assert.equal(parseFallback('save palace').ops[0].op, 'save');
  assert.equal(parseFallback('undo that').ops[0].op, 'undo');
  assert.equal(parseFallback('clear all').ops[0].op, 'clear');
});

test('a bare noun is a search, not a scene command', () => {
  assert.deepEqual(parseFallback('apple').ops, []);
});

test('god mode wake phrase is stripped', () => {
  const { ops } = parseFallback('hey god mode, place a lemon');
  assert.equal(ops[0].query, 'lemon');
});

test('normalizeOps rejects unknown operations and empty queries', () => {
  const result = normalizeOps({
    say: 'ok',
    ops: [
      { op: 'explode' },
      { op: 'place', query: '' },
      { op: 'place', query: 'apple', word: 'सेब' },
      { op: 'next_locus' },
    ],
  });
  assert.equal(result.ops.length, 2);
  assert.equal(result.ops[0].op, 'place');
  assert.equal(result.ops[0].query, 'apple');
  assert.equal(result.ops[1].op, 'next_locus');
});

test('normalizeOps caps a runaway plan', () => {
  const ops = Array.from({ length: 20 }, () => ({ op: 'next_locus' }));
  assert.equal(normalizeOps({ ops }).ops.length, 6);
});

test('room, transform, and delete commands parse', () => {
  assert.deepEqual(parseFallback('go to the kitchen').ops[0], { op: 'set_room', room: 'kitchen' });
  assert.deepEqual(parseFallback('go to the living room').ops[0], { op: 'set_room', room: 'mansion' });
  assert.equal(parseFallback('make it bigger').ops[0].op, 'scale');
  assert.ok(parseFallback('turn left').ops[0].degrees < 0);
  assert.deepEqual(parseFallback('delete it').ops[0], { op: 'delete' });
});

test('normalizeOps validates new operations', () => {
  const result = normalizeOps({
    ops: [
      { op: 'set_room', room: 'zoo' },
      { op: 'scale', factor: 9 },
      { op: 'rotate', degrees: -90 },
      { op: 'delete' },
      { op: 'set_room', room: '' },
    ],
  });
  assert.equal(result.ops.length, 4);
  assert.equal(result.ops[0].room, 'zoo');
  assert.equal(result.ops[1].factor, 3);
  assert.equal(result.ops[2].degrees, -90);
  assert.equal(result.ops[3].op, 'delete');
});
