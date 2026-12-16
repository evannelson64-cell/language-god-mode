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
  const requestedLicenses = [];
  globalThis.fetch = async (url, options) => {
    const requestUrl = new URL(url);
    const license = requestUrl.searchParams.get('license');
    requestedLicenses.push(license);
    authorization = options.headers.Authorization;
    return {
      ok: true,
      json: async () => ({
        results: [{
          uid: `session-model-${license}`,
          name: `Session model ${license}`,
          license: { slug: license, label: license.toUpperCase() },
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
    assert.deepEqual(new Set(requestedLicenses), new Set(['cc0', 'cc-by', 'cc-by-sa']));
    assert.equal(result.results.filter((item) => item.provider === 'sketchfab').length, 3);
    assert.ok(!result.results.some((item) => item.key === 'sketchfab:restricted-model'));
  } finally {
    globalThis.fetch = originalFetch;
  }
});
