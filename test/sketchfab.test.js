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
  // Real search results carry license { uid, label } with no slug; mocking a
  // slug here is what let the live search silently return nothing.
  const labels = {
    cc0: 'CC0 Public Domain',
    by: 'CC Attribution',
    'by-sa': 'CC Attribution-ShareAlike',
  };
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
          license: { uid: `license-${license}`, label: labels[license] },
          thumbnails: { images: [] },
          isDownloadable: true,
          faceCount: 100,
        }, {
          uid: 'restricted-model',
          name: 'Restricted model',
          license: { uid: 'license-nc', label: 'CC Attribution-NonCommercial' },
        }],
      }),
    };
  };

  try {
    const token = 'test-session-token';
    const status = providerStatus(token).find((provider) => provider.id === 'sketchfab');
    const result = await searchAll('session-token-regression', { limit: 6, sketchfabToken: token });

    assert.equal(status.enabled, true);
    assert.equal(status.tokenConfigured, true);
    assert.equal(authorization, `Token ${token}`);
    assert.deepEqual(new Set(requestedLicenses), new Set(['cc0', 'by', 'by-sa']));
    const sketchfabResults = result.results.filter((item) => item.provider === 'sketchfab');
    assert.equal(sketchfabResults.length, 3);
    assert.deepEqual(
      new Set(sketchfabResults.map((item) => item.license)),
      new Set(Object.values(labels)),
    );
    assert.ok(!result.results.some((item) => item.key === 'sketchfab:restricted-model'));
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('Sketchfab search works without a token and sends no Authorization header', async () => {
  const originalFetch = globalThis.fetch;
  const originalToken = process.env.SKETCHFAB_TOKEN;
  delete process.env.SKETCHFAB_TOKEN;
  const authorizations = [];
  globalThis.fetch = async (url, options) => {
    authorizations.push(options.headers.Authorization);
    return {
      ok: true,
      json: async () => ({
        results: [{
          uid: 'keyless-model',
          name: 'Keyless model',
          license: { uid: 'license-cc0', label: 'CC0 Public Domain' },
          thumbnails: { images: [] },
          isDownloadable: true,
          faceCount: 100,
        }],
      }),
    };
  };

  try {
    const status = providerStatus().find((provider) => provider.id === 'sketchfab');
    const results = await searchSketchfab('chair', { limit: 6 });

    assert.equal(status.enabled, true);
    assert.equal(status.tokenConfigured, false);
    assert.deepEqual(authorizations, [undefined, undefined, undefined]);
    assert.equal(results.length, 1);
    assert.equal(results[0].license, 'CC0 Public Domain');
  } finally {
    globalThis.fetch = originalFetch;
    if (originalToken === undefined) delete process.env.SKETCHFAB_TOKEN;
    else process.env.SKETCHFAB_TOKEN = originalToken;
  }
});
