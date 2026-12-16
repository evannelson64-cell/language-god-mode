// Provider registry. Search is federated: every enabled source answers, results
// are interleaved so no one source owns the grid, and thumbnails carry their
// license badge into the picker.

import * as polyhaven from './polyhaven.js';
import * as sketchfab from './sketchfab.js';
import * as library from './library.js';
import { createHash } from 'node:crypto';

const PROVIDERS = [library, polyhaven, sketchfab];
const CACHE_TTL_MS = 5 * 60 * 1000;
const searchCache = new Map();

export function providerStatus(sketchfabToken = '') {
  return PROVIDERS.map((p) => ({
    id: p.PROVIDER.id,
    label: p.PROVIDER.label,
    license: p.PROVIDER.license,
    homepage: p.PROVIDER.homepage,
    enabled: p === sketchfab ? p.enabled() : true,
    // Sketchfab search is keyless; a token is only needed to download.
    ...(p === sketchfab ? { tokenConfigured: p.tokenConfigured(sketchfabToken) } : {}),
    needsKey: p.PROVIDER.needsKey || null,
  }));
}

function interleave(lists) {
  const out = [];
  const max = Math.max(0, ...lists.map((l) => l.length));
  for (let i = 0; i < max; i++) {
    for (const list of lists) if (list[i]) out.push(list[i]);
  }
  return out;
}

export async function searchAll(query, { limit = 24, sketchfabToken = '' } = {}) {
  const q = String(query || '').trim();
  if (!q) return { results: [], warnings: [] };

  const tokenScope = sketchfabToken
    ? createHash('sha256').update(sketchfabToken).digest('hex')
    : 'server';
  const cacheKey = `${q}::${limit}::${tokenScope}`;
  const hit = searchCache.get(cacheKey);
  if (hit && Date.now() - hit.at < CACHE_TTL_MS) return hit.value;

  const warnings = [];
  const settled = await Promise.all(
    PROVIDERS.map(async (p) => {
      try {
        return await p.search(q, {
          limit,
          ...(p === sketchfab ? { token: sketchfabToken } : {}),
        });
      } catch (err) {
        warnings.push(`${p.PROVIDER.label}: ${err.message}`);
        return [];
      }
    }),
  );

  const results = interleave(settled).slice(0, limit);
  const value = { results, warnings, providers: providerStatus(sketchfabToken) };
  searchCache.set(cacheKey, { at: Date.now(), value });
  if (searchCache.size > 200) {
    const oldest = [...searchCache.entries()].sort((a, b) => a[1].at - b[1].at)[0];
    if (oldest) searchCache.delete(oldest[0]);
  }
  return value;
}

export function parseKey(key) {
  const text = String(key || '');
  const i = text.indexOf(':');
  if (i < 1) throw new Error('bad asset key');
  return { provider: text.slice(0, i), id: text.slice(i + 1) };
}

export async function resolveKey(key, { sketchfabToken = '' } = {}) {
  const { provider, id } = parseKey(key);
  if (provider === 'polyhaven') return { ...(await polyhaven.resolve(id)), provider };
  if (provider === 'sketchfab') {
    return { ...(await sketchfab.resolve(id, { token: sketchfabToken })), provider };
  }
  if (provider === 'library') return { ...(await library.resolve(id)), provider };
  throw new Error(`unknown provider: ${provider}`);
}

// Used by the voice pipeline: take the best downloadable match, fall back to a
// procedural stand-in so a command never fails outright.
export async function resolveQuery(query, { sketchfabToken = '' } = {}) {
  const { results, warnings } = await searchAll(query, { limit: 8, sketchfabToken });
  const candidates = results.filter((r) => r.downloadable);
  const errors = [...warnings];
  for (const candidate of candidates.slice(0, 4)) {
    try {
      const asset = await resolveKey(candidate.key, { sketchfabToken });
      return { ...candidate, ...asset, key: candidate.key, provider: candidate.provider };
    } catch (err) {
      errors.push(`${candidate.name}: ${err.message}`);
    }
  }
  return { ...polyhaven.fallback(query), errors, key: null };
}
