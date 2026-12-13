// Poly Haven provider — CC0 models, no API key required.
// Search uses the public asset list; resolve downloads gltf + bin + textures
// once into assets/cache and returns a same-origin URL.

import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  tokenize,
  createSearchIndex,
  scoreEntry,
  searchIndex,
  kindFor,
  fallback,
} from '../../public/src/shared/search.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..');
const CACHE_DIR = path.join(ROOT, 'assets', 'cache', 'polyhaven');
const INDEX_FILE = path.join(ROOT, 'server', 'data', 'polyhaven.json');

export { tokenize, createSearchIndex, scoreEntry, searchIndex, kindFor };

export const PROVIDER = {
  id: 'polyhaven',
  label: 'Poly Haven',
  license: 'CC0',
  homepage: 'https://polyhaven.com/models',
  needsKey: null,
};

let indexPromise = null;
async function loadIndex() {
  if (!indexPromise) {
    indexPromise = readFile(INDEX_FILE, 'utf8').then((txt) => createSearchIndex(JSON.parse(txt)));
  }
  return indexPromise;
}

export async function search(query, { limit = 8 } = {}) {
  const idx = await loadIndex();
  return searchIndex(idx, query, limit).map((entry) => ({
    key: `polyhaven:${entry.id}`,
    provider: PROVIDER.id,
    providerLabel: PROVIDER.label,
    id: entry.id,
    name: entry.name,
    license: 'CC0',
    author: Object.keys(entry.authors || {})[0] || 'Poly Haven',
    thumb: entry.thumb,
    polycount: entry.polycount,
    page: `https://polyhaven.com/a/${entry.id}`,
    downloadable: true,
    kind: kindFor(query, entry.name),
  }));
}

async function download(url, dest) {
  const res = await fetch(url, { signal: AbortSignal.timeout(90000) });
  if (!res.ok) throw new Error(`download ${res.status}`);
  await mkdir(path.dirname(dest), { recursive: true });
  await writeFile(dest, Buffer.from(await res.arrayBuffer()));
}

export async function resolve(id) {
  const dir = path.join(CACHE_DIR, id);
  const marker = path.join(dir, '.asset.json');
  try {
    const saved = JSON.parse(await readFile(marker, 'utf8'));
    return { ...saved, url: `/assets/cache/polyhaven/${id}/${saved.file}`, cached: true };
  } catch { /* not cached */ }

  const metaRes = await fetch(`https://api.polyhaven.com/files/${encodeURIComponent(id)}`, {
    signal: AbortSignal.timeout(30000),
  });
  if (!metaRes.ok) throw new Error(`Poly Haven files ${metaRes.status}`);
  const files = await metaRes.json();
  const variant = files?.gltf?.['1k']?.gltf;
  if (!variant?.url) throw new Error('No 1k gltf for ' + id);

  await Promise.all(
    Object.entries(variant.include || {}).map(([rel, info]) =>
      download(info.url, path.join(dir, rel)),
    ),
  );
  const file = path.basename(new URL(variant.url).pathname);
  await download(variant.url, path.join(dir, file));

  const raw = JSON.parse(await readFile(INDEX_FILE, 'utf8'));
  const info = raw[id] || {};
  const saved = {
    id,
    name: info.name || id,
    license: 'CC0',
    author: Object.keys(info.authors || {})[0] || 'Poly Haven',
    source: `https://polyhaven.com/a/${id}`,
    polycount: info.polycount || 0,
    file,
  };
  await writeFile(marker, JSON.stringify(saved, null, 2));
  return { ...saved, url: `/assets/cache/polyhaven/${id}/${file}`, cached: false };
}

export { fallback };
