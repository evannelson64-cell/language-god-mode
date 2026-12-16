import test from 'node:test';
import assert from 'node:assert/strict';

import { providerStatus, searchAll } from '../server/providers/index.js';

test('session Sketchfab token enables federated search without server environment storage', async () => {
  const originalFetch = globalThis.fetch;
  let authorization;
  globalThis.fetch = async (_url, options) => {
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
    assert.ok(result.results.some((item) => item.key === 'sketchfab:session-model'));
  } finally {
    globalThis.fetch = originalFetch;
  }
});
