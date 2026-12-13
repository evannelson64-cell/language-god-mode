import test from 'node:test';
import assert from 'node:assert/strict';

import {
  createSearchIndex,
  searchIndex,
  scoreEntry,
  tokenize,
} from '../server/providers/polyhaven.js';

const index = createSearchIndex({
  food_apple_01: {
    name: 'Food Apple 01',
    tags: ['fruit', 'red', 'food'],
    categories: ['food'],
    polycount: 7012,
    authors: { 'Kirill Sannikov': 'All' },
  },
  WoodenTable_01: {
    name: 'Wooden Table 01',
    tags: ['wood', 'furniture', 'table'],
    categories: ['furniture'],
    polycount: 952,
    authors: { 'James Ray': 'All' },
  },
  GothicBed_01: {
    name: 'Gothic Bed 01',
    tags: ['bed', 'gothic', 'wood'],
    categories: ['furniture'],
    polycount: 18741,
    authors: { 'Kirill Sannikov': 'All' },
  },
  Giant_Prop: {
    name: 'Giant Prop',
    tags: ['chair'],
    categories: ['furniture'],
    polycount: 250000,
    authors: {},
  },
  WoodenChair_01: {
    name: 'Wooden Chair 01',
    tags: ['chair', 'furniture', 'wood'],
    categories: ['furniture'],
    polycount: 19992,
    authors: { 'James Ray': 'All' },
  },
});

test('tokenize drops filler words but keeps nouns', () => {
  assert.deepEqual(tokenize('put a red apple on the table'), ['apple', 'on', 'table']);
});

test('alias resolves the exact expected model', () => {
  const results = searchIndex(index, 'apple');
  assert.equal(results[0].id, 'food_apple_01');
});

test('alias survives color adjectives', () => {
  const results = searchIndex(index, 'red apple');
  assert.equal(results[0].id, 'food_apple_01');
});

test('tag search finds furniture', () => {
  const results = searchIndex(index, 'chair');
  assert.ok(results.length >= 1);
  assert.equal(results[0].id, 'WoodenChair_01');
});

test('overweight models are excluded from the index', () => {
  assert.ok(!index.some((entry) => entry.id === 'Giant_Prop'));
});

test('unknown words return nothing', () => {
  assert.deepEqual(searchIndex(index, 'xylophone'), []);
});

test('name matches outrank tag matches', () => {
  const a = scoreEntry('table', index.find((e) => e.id === 'WoodenTable_01'));
  const b = scoreEntry('table', index.find((e) => e.id === 'GothicBed_01'));
  assert.ok(a > b);
});
