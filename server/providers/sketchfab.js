// Sketchfab provider — CC0 / CC-BY / CC-BY-SA models.
// Needs a free API token: https://sketchfab.com/settings/password
// (create an API token, then put it in .env as SKETCHFAB_TOKEN).
//
// Search works for any token. Downloading a model requires the token to have
// download access and the model to be marked downloadable on Sketchfab.

import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..');
const CACHE_DIR = path.join(ROOT, 'assets', 'cache', 'sketchfab');

const API = 'https://api.sketchfab.com/v3';
const ALLOWED = new Set(['cc0', 'cc-by', 'cc-by-sa']);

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

export function enabled(override = '') {
  return Boolean(token(override));
}

function thumbOf(model) {
  const images = model?.thumbnails?.images || [];
  if (!images.length) return null;
  const sorted = [...images].sort((a, b) => (a.width || 0) - (b.width || 0));
  return (sorted.find((i) => (i.width || 0) >= 256) || sorted[sorted.length - 1]).url;
}

function licenseOf(model) {
  const slug = (model?.license?.slug || '').toLowerCase();
  const label = model?.license?.label || slug.toUpperCase() || 'CC';
  return { slug, label };
}

export async function search(query, { limit = 12, token: tokenOverride = '' } = {}) {
  const apiToken = token(tokenOverride);
  if (!apiToken) return [];
  const pages = await Promise.all([...ALLOWED].map(async (license) => {
    const url = new URL(`${API}/search`);
    url.searchParams.set('type', 'models');
    url.searchParams.set('q', query);
    url.searchParams.set('downloadable', 'true');
    url.searchParams.set('count', String(Math.min(limit, 24)));
    url.searchParams.set('license', license);

    const res = await fetch(url, {
      headers: { Authorization: `Token ${apiToken}` },
      signal: AbortSignal.timeout(20000),
    });
    if (!res.ok) {
      const detail = await res.text().catch(() => '');
      throw new Error(`Sketchfab search ${res.status}${detail ? `: ${detail.slice(0, 120)}` : ''}`);
    }
    const data = await res.json();
    return data.results || [];
  }));

  const models = [];
  const seen = new Set();
  for (let index = 0; index < Math.max(0, ...pages.map((page) => page.length)); index++) {
    for (const page of pages) {
      const model = page[index];
      if (model && !seen.has(model.uid)) {
        seen.add(model.uid);
        models.push(model);
      }
    }
  }

  return models
    .map((model) => {
      const lic = licenseOf(model);
      if (!ALLOWED.has(lic.slug)) return null;
      return {
        key: `sketchfab:${model.uid}`,
        provider: PROVIDER.id,
        providerLabel: PROVIDER.label,
        id: model.uid,
        name: model.name,
        license: lic.label,
        author: model.user?.displayName || model.user?.username || 'Sketchfab',
        thumb: thumbOf(model),
        polycount: model.faceCount || 0,
        page: model.viewerUrl || `https://sketchfab.com/3d-models/${model.uid}`,
        downloadable: Boolean(model.isDownloadable),
        kind: 'prop',
      };
    })
    .filter(Boolean)
    .slice(0, limit);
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

  const res = await fetch(`${API}/models/${encodeURIComponent(uid)}/download`, {
    headers: { Authorization: `Token ${apiToken}` },
    signal: AbortSignal.timeout(30000),
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => '');
    throw new Error(`Sketchfab download ${res.status}${detail ? `: ${detail.slice(0, 120)}` : ''}`);
  }
  const data = await res.json();
  const glb = data.glb || data.gltf;
  if (!glb?.url) throw new Error('Sketchfab gave no glTF download for this model');

  const dl = await fetch(glb.url, { signal: AbortSignal.timeout(120000) });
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
