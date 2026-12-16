// Client-side backend for the static GitHub Pages build. GitHub Pages cannot
// run the Node API, so search, asset resolution, labels, commands and palace
// storage all move into the browser.

import { LANGUAGES, lookupVocab, enrichVocab } from './shared/hindi.js';
import { createSearchIndex, searchIndex, kindFor, fallback } from './shared/search.js';
import { parseFallback } from './shared/intent.js';

const INDEX_URL = new URL('../data/polyhaven.json', import.meta.url);
const FILES_URL = 'https://api.polyhaven.com/files/';
const STORE_PREFIX = 'lgm:palace:';
const DEFAULT_PALACE = 'demo';
const MAX_OBJECTS = 400;

let indexPromise = null;
const assetCache = new Map();

const CONFIG = {
  ok: true,
  static: true,
  languages: Object.entries(LANGUAGES).map(([id, value]) => ({ id, ...value })),
  providers: [
    {
      id: 'sketchfab',
      label: 'Sketchfab',
      license: 'CC0 / CC-BY',
      homepage: 'https://sketchfab.com',
      enabled: true,
      needsKey: 'a server',
    },
    {
      id: 'polyhaven',
      label: 'Poly Haven',
      license: 'CC0',
      homepage: 'https://polyhaven.com/models',
      enabled: false,
      needsKey: null,
    },
    {
      id: 'library',
      label: 'Your library',
      license: 'Local files',
      homepage: 'https://github.com',
      enabled: false,
      needsKey: 'a server',
    },
  ],
  asr: { mode: 'browser', model: 'browser speech engine' },
  llm: 'rules',
};

function clean(value, max = 200) {
  return String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
}

function palaceKey(id) {
  return STORE_PREFIX + (clean(id, 48).replace(/[^a-z0-9_-]/gi, '') || DEFAULT_PALACE);
}

function emptyPalace(id = DEFAULT_PALACE) {
  return {
    version: 2,
    id,
    name: 'Hindi Starter Palace',
    language: 'hi',
    room: 'kitchen',
    objects: [],
  };
}

function vocabFor(query) {
  return lookupVocab('hi', query) || { word: '', roman: '', sentence: '', gloss: '' };
}

async function loadIndex() {
  if (!indexPromise) {
    indexPromise = fetch(INDEX_URL)
      .then((res) => {
        if (!res.ok) throw new Error(`search index ${res.status}`);
        return res.json();
      })
      .then(createSearchIndex);
  }
  return indexPromise;
}

function resultFor(entry, query) {
  return {
    key: `polyhaven:${entry.id}`,
    provider: 'polyhaven',
    providerLabel: 'Poly Haven',
    id: entry.id,
    name: entry.name,
    license: 'CC0',
    author: Object.keys(entry.authors || {})[0] || 'Poly Haven',
    thumb: entry.thumb,
    polycount: entry.polycount,
    page: `https://polyhaven.com/a/${entry.id}`,
    downloadable: true,
    kind: kindFor(query, entry.name),
  };
}

export async function search(query, limit = 24) {
  const q = String(query || '').trim();
  if (!q) return { q, results: [], warnings: [] };
  try {
    const index = await loadIndex();
    const results = searchIndex(index, q, Math.min(Number(limit) || 24, 48)).map((entry) => resultFor(entry, q));
    return { q, results, warnings: [] };
  } catch (err) {
    return { q, results: [], warnings: [`Could not read the Poly Haven index: ${err.message}`] };
  }
}

// Poly Haven ships .gltf + loose textures. The gltf's relative paths are not
// hosted next to the .gltf, so rewrite every buffer/image URI to the absolute
// URL listed in the files API, then hand the loader a blob URL.
async function resolvePolyhaven(id) {
  if (assetCache.has(id)) return assetCache.get(id);

  const task = (async () => {
    const metaRes = await fetch(`${FILES_URL}${encodeURIComponent(id)}`);
    if (!metaRes.ok) throw new Error(`Poly Haven files ${metaRes.status}`);
    const files = await metaRes.json();
    const variant = files?.gltf?.['1k']?.gltf;
    if (!variant?.url) throw new Error(`No 1k glTF for ${id}`);

    const gltfRes = await fetch(variant.url);
    if (!gltfRes.ok) throw new Error(`glTF ${gltfRes.status}`);
    const doc = JSON.parse(await gltfRes.text());
    const include = variant.include || {};
    const base = new URL(variant.url);
    const absolute = (uri) => {
      if (!uri || /^(data:|https?:|blob:)/i.test(uri)) return uri;
      if (include[uri]?.url) return include[uri].url;
      return new URL(uri, base).href;
    };
    for (const buffer of doc.buffers || []) buffer.uri = absolute(buffer.uri);
    for (const image of doc.images || []) image.uri = absolute(image.uri);

    const blob = new Blob([JSON.stringify(doc)], { type: 'model/gltf+json' });
    const url = URL.createObjectURL(blob);

    const index = await loadIndex();
    const entry = index.find((item) => item.id === id);
    return {
      url,
      id,
      name: entry?.name || id,
      license: 'CC0',
      author: Object.keys(entry?.authors || {})[0] || 'Poly Haven',
      source: `https://polyhaven.com/a/${id}`,
      polycount: entry?.polycount || 0,
      kind: kindFor('', entry?.name || id),
    };
  })();

  assetCache.set(id, task);
  try {
    return await task;
  } catch (err) {
    assetCache.delete(id);
    throw err;
  }
}

async function resolveResult(result) {
  const id = result.id || String(result.key || '').split(':')[1];
  if (!id) throw new Error('Missing Poly Haven model id');
  const asset = await resolvePolyhaven(id);
  return {
    ...asset,
    key: result.key || `polyhaven:${id}`,
    provider: 'polyhaven',
    providerLabel: 'Poly Haven',
    page: result.page || asset.source,
    vocab: vocabFor(result.name || result.query || id),
  };
}

async function asset(result) {
  return resolveResult(result || {});
}

async function label(query) {
  return vocabFor(query);
}

async function command(text) {
  const parsed = parseFallback(text);
  const ops = [];
  for (const op of parsed.ops) {
    if (op.op === 'place') {
      let resolved = null;
      try {
        const found = await search(op.query, 8);
        const candidate = found.results.find((item) => item.downloadable) || found.results[0];
        if (candidate) resolved = await resolveResult(candidate);
      } catch { /* use a procedural stand-in below */ }
      if (!resolved) {
        resolved = {
          ...fallback(op.query),
          key: null,
          provider: 'procedural',
          providerLabel: 'Procedural',
        };
      }
      ops.push({ ...enrichVocab(op, 'hi'), asset: resolved });
    } else {
      ops.push(op);
    }
  }
  return { say: parsed.say, ops, engine: 'rules' };
}

async function loadPalace(id = DEFAULT_PALACE) {
  let stored = null;
  try {
    const raw = localStorage.getItem(palaceKey(id));
    if (raw) stored = JSON.parse(raw);
  } catch { /* storage may be disabled; start empty */ }

  if (!stored) return emptyPalace(id);
  stored.id = id;
  stored.objects = Array.isArray(stored.objects) ? stored.objects.slice(0, MAX_OBJECTS) : [];

  // Blob URLs do not survive a reload, so re-resolve saved Poly Haven keys.
  stored.objects = await Promise.all(stored.objects.map(async (item) => {
    if (!item || !item.asset) return item;
    const saved = { ...item, asset: { ...item.asset } };
    const missingUrl = !saved.asset.url || /^blob:/i.test(saved.asset.url);
    if (saved.asset.key && missingUrl) {
      try {
        const resolved = await resolvePolyhaven(String(saved.asset.key).split(':')[1]);
        saved.asset.url = resolved.url;
        saved.asset.provider = saved.asset.provider || 'polyhaven';
        saved.asset.providerLabel = saved.asset.providerLabel || 'Poly Haven';
        saved.asset.name = saved.asset.name || resolved.name;
        saved.asset.license = saved.asset.license || 'CC0';
      } catch {
        saved.asset.url = '';
      }
    }
    if (!saved.vocab?.word) saved.vocab = vocabFor(saved.query || saved.asset.name);
    return saved;
  }));

  return stored;
}

async function savePalace(palace) {
  const id = clean(palace?.id || DEFAULT_PALACE, 48).replace(/[^a-z0-9_-]/gi, '') || DEFAULT_PALACE;
  const objects = (Array.isArray(palace?.objects) ? palace.objects : [])
    .slice(0, MAX_OBJECTS)
    .map((item) => ({
      query: clean(item?.query || item?.asset?.name || 'object', 120),
      room: item?.room,
      vocab: item?.vocab || null,
      transform: item?.transform,
      asset: {
        ...(item?.asset || {}),
        url: '',
        key: item?.asset?.key || '',
      },
    }));

  const stored = {
    version: 2,
    id,
    name: clean(palace?.name || 'Hindi Starter Palace', 120),
    language: LANGUAGES[palace?.language] ? palace.language : 'hi',
    room: ['kitchen', 'bedroom', 'bathroom', 'mansion', 'zoo'].includes(palace?.room) ? palace.room : 'kitchen',
    updated: new Date().toISOString(),
    objects,
  };

  try {
    localStorage.setItem(palaceKey(id), JSON.stringify(stored));
  } catch {
    throw new Error('Browser storage is full or disabled. Clear the room and save again.');
  }
  return { ok: true, id, objects: objects.length };
}

export const staticBackend = {
  config: async () => CONFIG,
  search,
  asset,
  label,
  command,
  transcribe: async () => {
    throw new Error('Cloud transcription is unavailable on the static site. Use the browser voice or type your command.');
  },
  loadPalace,
  savePalace,
};
