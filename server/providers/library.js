// Local library provider — the reliable, no-network path.
//
// Drop any .glb/.gltf into assets/library/ (Kenney, Quaternius, your own
// downloads) and it becomes searchable. An optional same-name .png/.jpg is
// used as the thumbnail. Everything here is assumed to be licensed for reuse;
// keep the license note in a same-name .license.txt if you want the credit.

import { readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..');
const LIBRARY_DIR = path.join(ROOT, 'assets', 'library');

export const PROVIDER = {
  id: 'library',
  label: 'My library',
  license: 'your files',
  homepage: 'assets/library/',
  needsKey: null,
};

const FOOD = /\b(apple|banana|lemon|lime|cake|avocado|kiwi|onion|pear|food|fruit|vegetable|bread|cheese)\b/i;

async function walk(dir, base = '') {
  let entries;
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch {
    return [];
  }
  const out = [];
  for (const entry of entries) {
    const rel = path.join(base, entry.name);
    if (entry.isDirectory()) out.push(...(await walk(path.join(dir, entry.name), rel)));
    else if (/\.(glb|gltf)$/i.test(entry.name)) out.push(rel);
  }
  return out;
}

export async function search(query, { limit = 12 } = {}) {
  const files = await walk(LIBRARY_DIR);
  const tokens = String(query || '').toLowerCase().split(/\s+/).filter(Boolean);
  return files
    .map((rel) => {
      const name = path.basename(rel).replace(/\.(glb|gltf)$/i, '').replace(/[-_]+/g, ' ');
      const hay = rel.toLowerCase();
      let score = 0;
      for (const token of tokens) if (hay.includes(token)) score += 1;
      return { rel, name, score };
    })
    .filter((r) => r.score > 0 || !tokens.length)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map(({ rel, name }) => {
      const stem = rel.replace(/\.(glb|gltf)$/i, '');
      return {
        key: `library:${rel}`,
        provider: PROVIDER.id,
        providerLabel: PROVIDER.label,
        id: rel,
        name,
        license: 'local',
        author: 'you',
        thumb: `/assets/library/${stem}.png`,
        polycount: 0,
        page: `/assets/library/${rel}`,
        downloadable: true,
        kind: FOOD.test(name) ? 'food' : 'prop',
      };
    });
}

export async function resolve(rel) {
  if (!/\.(glb|gltf)$/i.test(rel)) throw new Error('not a glTF file');
  return {
    id: rel,
    name: path.basename(rel).replace(/\.(glb|gltf)$/i, ''),
    license: 'local',
    source: `/assets/library/${rel}`,
    file: rel,
    url: `/assets/library/${encodeURI(rel).replace(/#/g, '%23')}`,
    cached: true,
  };
}
