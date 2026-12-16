// Sketchfab provider — CC0 / CC-BY / CC-BY-SA models.
// Search is keyless. Downloading a model needs a free API token with
// download access: https://sketchfab.com/settings/password
// (create an API token, then put it in .env as SKETCHFAB_TOKEN, or enter a
// tab-only token in the app). The API client itself is shared with the
// static GitHub Pages build; this module adds the on-disk download cache.

import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { searchSketchfab, sketchfabDownloadUrl } from '../../public/src/shared/sketchfab.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..');
const CACHE_DIR = path.join(ROOT, 'assets', 'cache', 'sketchfab');

export const PROVIDER = {
  id: 'sketchfab',
  label: 'Sketchfab',
  license: 'CC0 / CC-BY / CC-BY-SA',
  homepage: 'https://sketchfab.com/3d-models?features=downloadable&licenses=cc0,cc-by,cc-by-sa',
  needsKey: 'SKETCHFAB_TOKEN',
};

function token(override = '') {
  return override || process.env.SKETCHFAB_TOKEN || '';
}

// Search needs no token; only downloads do (see resolve()).
export function enabled() {
  return true;
}

export function tokenConfigured(override = '') {
  return Boolean(token(override));
}

export async function search(query, { limit = 12, token: tokenOverride = '' } = {}) {
  return searchSketchfab(query, { limit, token: token(tokenOverride) });
}

export async function resolve(uid, { token: tokenOverride = '' } = {}) {
  const dir = path.join(CACHE_DIR, uid);
  const marker = path.join(dir, '.asset.json');
  try {
    const saved = JSON.parse(await readFile(marker, 'utf8'));
    return { ...saved, url: `/assets/cache/sketchfab/${uid}/model.glb`, cached: true };
  } catch { /* not cached */ }

  const apiToken = token(tokenOverride);
  if (!apiToken) throw new Error('Set SKETCHFAB_TOKEN or enter a session token to download Sketchfab models');

  const glbUrl = await sketchfabDownloadUrl(uid, { token: apiToken });
  const dl = await fetch(glbUrl, { signal: AbortSignal.timeout(120000) });
  if (!dl.ok) throw new Error(`Sketchfab file ${dl.status}`);
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, 'model.glb'), Buffer.from(await dl.arrayBuffer()));

  const saved = {
    id: uid,
    name: 'Sketchfab model ' + uid,
    license: 'See Sketchfab page',
    source: `https://sketchfab.com/3d-models/${uid}`,
    file: 'model.glb',
  };
  await writeFile(marker, JSON.stringify(saved, null, 2));
  return { ...saved, url: `/assets/cache/sketchfab/${uid}/model.glb`, cached: false };
}
