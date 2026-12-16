import test from 'node:test';
import assert from 'node:assert/strict';

import { providerStatus, searchAll } from '../server/providers/index.js';
import { search as searchSketchfab } from '../server/providers/sketchfab.js';

test('Sketchfab search errors include the upstream response detail', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => ({
    ok: false,
    status: 400,
    text: async () => 'Invalid API token',
  });

  try {
    await assert.rejects(
      searchSketchfab('chair', { token: 'test-token' }),
      /Sketchfab search 400: Invalid API token/,
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('session Sketchfab token enables federated search without server environment storage', async () => {
  const originalFetch = globalThis.fetch;
  let authorization;
  let requestUrl;
  globalThis.fetch = async (url, options) => {
    requestUrl = new URL(url);
    authorization = options.headers.Authorization;
    return {
      ok: true,
      json: async () => ({
        results: [{
          uid: 'session-model',
          name: 'Session model',
          license: { slug: 'cc-by', label: 'CC BY' },
          thumbnails: { images: [] },
          isDownloadable: true,
          faceCount: 100,
        }, {
          uid: 'restricted-model',
          name: 'Restricted model',
          license: { slug: 'cc-by-nc', label: 'CC BY-NC' },
        }],
      }),
    };
  };

  try {
    const token = 'test-session-token';
    const status = providerStatus(token).find((provider) => provider.id === 'sketchfab');
    const result = await searchAll('session-token-regression', { limit: 6, sketchfabToken: token });

    assert.equal(status.enabled, true);
    assert.equal(authorization, `Token ${token}`);
    assert.equal(requestUrl.searchParams.has('license'), false);
    assert.ok(result.results.some((item) => item.key === 'sketchfab:session-model'));
    assert.ok(!result.results.some((item) => item.key === 'sketchfab:restricted-model'));
  } finally {
    globalThis.fetch = originalFetch;
  }
});
