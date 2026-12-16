// Shared Sketchfab client used by the Node server and the static
// GitHub Pages build. Search is keyless; downloading a model needs a
// free API token with download access:
// https://sketchfab.com/settings/password

const API = 'https://api.sketchfab.com/v3';

export const SKETCHFAB_LICENSES = ['cc0', 'by', 'by-sa'];
const ALLOWED = new Set(SKETCHFAB_LICENSES);

// The search API filters by these identifiers but does not return them:
// each result's license is only { uid, label }, e.g. "CC Attribution".
// Map the labels (and slug spellings, if they ever appear) back to the
// identifiers so allowed results are not filtered out after the fact.
const LICENSE_IDS = new Map([
  ['cc0', 'cc0'],
  ['cc0 public domain', 'cc0'],
  ['by', 'by'],
  ['cc-by', 'by'],
  ['cc attribution', 'by'],
  ['by-sa', 'by-sa'],
  ['cc-by-sa', 'by-sa'],
  ['cc attribution-sharealike', 'by-sa'],
  ['cc attribution-share alike', 'by-sa'],
]);

export function sketchfabLicenseId(model, requestedLicense) {
  const rawSlug = (model?.license?.slug || '').trim().toLowerCase();
  const label = (model?.license?.label || '').trim();
  return LICENSE_IDS.get(rawSlug) || LICENSE_IDS.get(label.toLowerCase())
    // No usable license metadata: trust the server-side license filter
    // this result came from. Explicit non-allowed licenses (e.g. CC BY-NC)
    // still fall through empty and are dropped by the caller.
    || (!rawSlug && !label ? requestedLicense : '');
}

function thumbOf(model) {
  const images = model?.thumbnails?.images || [];
  if (!images.length) return null;
  const sorted = [...images].sort((a, b) => (a.width || 0) - (b.width || 0));
  return (sorted.find((i) => (i.width || 0) >= 256) || sorted[sorted.length - 1]).url;
}

async function sketchfabError(res, action) {
  const detail = await res.text().catch(() => '');
  return new Error(`Sketchfab ${action} ${res.status}${detail ? `: ${detail.slice(0, 120)}` : ''}`);
}

export async function searchSketchfab(query, { limit = 12, token = '', fetchImpl = fetch } = {}) {
  const pages = await Promise.all(SKETCHFAB_LICENSES.map(async (license) => {
    const url = new URL(`${API}/search`);
    url.searchParams.set('type', 'models');
    url.searchParams.set('q', query);
    url.searchParams.set('downloadable', 'true');
    url.searchParams.set('count', String(Math.min(limit, 24)));
    url.searchParams.set('license', license);

    const res = await fetchImpl(url, {
      // Only send the token when one is configured: a bad token turns an
      // otherwise keyless search into a 401.
      headers: token ? { Authorization: `Token ${token}` } : {},
      signal: AbortSignal.timeout(20000),
    });
    if (!res.ok) throw await sketchfabError(res, 'search');
    const data = await res.json();
    return (data.results || []).map((model) => ({ model, license }));
  }));

  const models = [];
  const seen = new Set();
  for (let index = 0; index < Math.max(0, ...pages.map((page) => page.length)); index++) {
    for (const page of pages) {
      const entry = page[index];
      if (entry && !seen.has(entry.model.uid)) {
        seen.add(entry.model.uid);
        models.push(entry);
      }
    }
  }

  return models
    .map(({ model, license }) => {
      const slug = sketchfabLicenseId(model, license);
      if (!ALLOWED.has(slug)) return null;
      return {
        key: `sketchfab:${model.uid}`,
        provider: 'sketchfab',
        providerLabel: 'Sketchfab',
        id: model.uid,
        name: model.name,
        license: (model.license?.label || '').trim() || slug.toUpperCase(),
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

// Returns the temporary GLB download URL for a model. Requires a token.
export async function sketchfabDownloadUrl(uid, { token = '', fetchImpl = fetch } = {}) {
  if (!token) {
    throw new Error('Connect a Sketchfab token in Sources & setup to download Sketchfab models');
  }
  const res = await fetchImpl(`${API}/models/${encodeURIComponent(uid)}/download`, {
    headers: { Authorization: `Token ${token}` },
    signal: AbortSignal.timeout(30000),
  });
  if (!res.ok) throw await sketchfabError(res, 'download');
  const data = await res.json();
  const glb = data.glb || data.gltf;
  if (!glb?.url) throw new Error('Sketchfab gave no glTF download for this model');
  return glb.url;
}
