import test from 'node:test';
import assert from 'node:assert/strict';

import { staticBackend } from '../public/src/backend-static.js';

const LABELS = {
  cc0: 'CC0 Public Domain',
  by: 'CC Attribution',
  'by-sa': 'CC Attribution-ShareAlike',
};

function installFetch({ sketchfabStatus = 200 } = {}) {
  const originalFetch = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (url, options = {}) => {
    const href = String(url);
    calls.push({ href, authorization: options.headers?.Authorization });
    if (href.includes('polyhaven.json')) {
      return {
        ok: true,
        json: async () => ({
          WoodenChair_01: {
            name: 'Wooden Chair',
            tags: ['chair'],
            categories: ['furniture'],
            polycount: 1000,
            authors: { Tester: 'All' },
          },
        }),
      };
    }
    if (href.includes('api.sketchfab.com/v3/search')) {
      if (sketchfabStatus !== 200) {
        return {
          ok: false,
          status: sketchfabStatus,
          text: async () => '{"detail":"Invalid API token"}',
        };
      }
      const license = new URL(href).searchParams.get('license');
      return {
        ok: true,
        json: async () => ({
          results: [{
            uid: `static-model-${license}`,
            name: `Static chair ${license}`,
            license: { uid: `license-${license}`, label: LABELS[license] },
            thumbnails: { images: [] },
            isDownloadable: true,
            faceCount: 100,
          }],
        }),
      };
    }
    if (href.includes('api.sketchfab.com/v3/models/')) {
      return {
        ok: true,
        json: async () => ({ glb: { url: 'https://media.sketchfab.com/model.glb' } }),
      };
    }
    throw new Error(`unexpected fetch ${href}`);
  };
  return {
    calls,
    restore: () => { globalThis.fetch = originalFetch; },
  };
}

test('static backend searches Sketchfab directly without a token', async () => {
  const mock = installFetch();
  try {
    staticBackend.setSketchfabToken('');
    const config = await staticBackend.config();
    const sketchfab = config.providers.find((provider) => provider.id === 'sketchfab');
    assert.equal(sketchfab.enabled, true);
    assert.equal(sketchfab.tokenConfigured, false);

    const result = await staticBackend.search('chair', 12);
    assert.equal(result.results.length, 3);
    assert.ok(result.results.every((item) => item.provider === 'sketchfab'));
    assert.deepEqual(result.warnings, []);
    assert.ok(mock.calls.every((call) => call.authorization === undefined));
  } finally {
    mock.restore();
  }
});

test('static backend downloads Sketchfab models with the tab token and reloads them', async () => {
  const mock = installFetch();
  const store = new Map();
  const originalStorage = globalThis.localStorage;
  globalThis.localStorage = {
    getItem: (key) => store.get(key) ?? null,
    setItem: (key, value) => store.set(key, value),
  };
  try {
    staticBackend.setSketchfabToken('tab-token');
    const config = await staticBackend.config();
    assert.equal(
      config.providers.find((provider) => provider.id === 'sketchfab').tokenConfigured,
      true,
    );

    const asset = await staticBackend.asset({
      key: 'sketchfab:static-model-cc0',
      provider: 'sketchfab',
      id: 'static-model-cc0',
      name: 'Static chair cc0',
      license: 'CC0 Public Domain',
    });
    assert.equal(asset.url, 'https://media.sketchfab.com/model.glb');
    assert.equal(asset.provider, 'sketchfab');
    assert.ok(mock.calls.some((call) => call.authorization === 'Token tab-token'));

    await staticBackend.savePalace({
      id: 'demo',
      language: 'hi',
      room: 'kitchen',
      objects: [{ query: 'chair', room: 'kitchen', asset, vocab: null, transform: null }],
    });
    const palace = await staticBackend.loadPalace('demo');
    assert.equal(palace.objects[0].asset.url, 'https://media.sketchfab.com/model.glb');
    assert.equal(palace.objects[0].asset.key, 'sketchfab:static-model-cc0');
  } finally {
    staticBackend.setSketchfabToken('');
    globalThis.localStorage = originalStorage;
    mock.restore();
  }
});

test('static search falls back to Poly Haven when Sketchfab rejects the token', async () => {
  const mock = installFetch({ sketchfabStatus: 401 });
  try {
    staticBackend.setSketchfabToken('bad-token');
    const result = await staticBackend.search('chair', 12);
    assert.match(result.warnings[0], /^Sketchfab: Sketchfab search 401/);
    assert.ok(result.results.some((item) => item.provider === 'polyhaven'));
  } finally {
    staticBackend.setSketchfabToken('');
    mock.restore();
  }
});
