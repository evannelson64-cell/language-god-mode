// One API surface for the Node server and the static GitHub Pages build.
// The first config request decides which backend to use.

import { runtime } from './runtime.js';

let sketchfabToken = '';

function endpoint(path) {
  return `${runtime.apiBaseUrl}${path}`;
}

async function request(url, options = {}) {
  const parsed = new URL(url, location.href);
  const headers = new Headers(options.headers || {});
  if (sketchfabToken && ['/api/config', '/api/search', '/api/asset', '/api/command'].includes(parsed.pathname)) {
    headers.set('x-sketchfab-token', sketchfabToken);
  }
  const res = await fetch(url, { ...options, headers });
  const type = res.headers.get('content-type') || '';
  const body = type.includes('application/json') ? await res.json() : await res.text();
  if (!res.ok) {
    const err = new Error(body?.error || `Request failed (${res.status})`);
    err.status = res.status;
    err.body = body;
    throw err;
  }
  return body;
}

const serverBackend = {
  config: () => request(endpoint('/api/config')),

  search: (q, limit = 24) =>
    request(endpoint(`/api/search?q=${encodeURIComponent(q)}&limit=${limit}`)),

  asset: (result, language = 'hi') => {
    const params = new URLSearchParams({
      key: result.key,
      q: result.name || '',
      language,
      page: result.page || '',
    });
    return request(endpoint(`/api/asset?${params}`)).then((asset) => {
      if (runtime.apiBaseUrl && asset.url?.startsWith('/')) {
        asset.url = new URL(asset.url, runtime.apiBaseUrl).href;
      }
      return asset;
    });
  },

  label: (q, language = 'hi') =>
    request(endpoint(`/api/label?q=${encodeURIComponent(q)}&language=${language}`)),

  command: (text, language = 'hi', history = []) =>
    request(endpoint('/api/command'), {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ text, language, history }),
    }),

  transcribe: (blob, ext = 'webm') =>
    request(endpoint(`/api/asr?ext=${encodeURIComponent(ext)}`), {
      method: 'POST',
      headers: { 'content-type': blob.type || 'audio/webm' },
      body: blob,
    }),

  loadPalace: (id = 'demo') => request(endpoint(`/api/palace/${id}`)),

  savePalace: (palace) =>
    request(endpoint(`/api/palace/${palace.id || 'demo'}`), {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(palace),
    }),

  health: () => request(endpoint('/api/health'), { signal: AbortSignal.timeout(12000) }),
};

let backendPromise = null;
let backendInstance = null;

function prefersStatic() {
  return !runtime.apiBaseUrl && (location.hostname.endsWith('.github.io')
    || location.protocol === 'file:'
    || new URLSearchParams(location.search).has('static'));
}

function getBackend() {
  if (!backendPromise) {
    backendPromise = (async () => {
      if (runtime.apiBaseUrl) {
        const config = await serverBackend.config();
        backendInstance = { config: async () => config, ...serverBackend };
        return backendInstance;
      }
      if (!prefersStatic()) {
        try {
          const config = await serverBackend.config();
          backendInstance = { config: async () => config, ...serverBackend };
          return backendInstance;
        } catch { /* static host: fall through */ }
      }
      // GitHub Pages (and any static host) has no /api. Use the browser;
      // Sketchfab is called directly from there.
      runtime.static = true;
      const { staticBackend } = await import('./backend-static.js?v=23');
      staticBackend.setSketchfabToken?.(sketchfabToken);
      backendInstance = staticBackend;
      return staticBackend;
    })();
  }
  return backendPromise;
}

export const api = {
  config: async () => (await getBackend()).config(),
  search: async (q, limit) => (await getBackend()).search(q, limit),
  asset: async (result, language) => (await getBackend()).asset(result, language),
  label: async (q, language) => (await getBackend()).label(q, language),
  command: async (text, language, history) => (await getBackend()).command(text, language, history),
  transcribe: async (blob, ext) => (await getBackend()).transcribe(blob, ext),
  loadPalace: async (id) => (await getBackend()).loadPalace(id),
  savePalace: async (palace) => (await getBackend()).savePalace(palace),
  health: async () => {
    if (runtime.static) {
      throw new Error('No API backend configured. Open Pages with ?api=https://<your-service>.onrender.com.');
    }
    return (await getBackend()).health();
  },
  connectionName: () => {
    const host = runtime.apiBaseUrl ? new URL(runtime.apiBaseUrl).hostname : '';
    return host.endsWith('.onrender.com') ? 'Render' : 'API backend';
  },
  isStatic: () => runtime.static,
  setSketchfabToken: (token) => {
    sketchfabToken = String(token || '').trim();
    // Static backend talks to Sketchfab directly; server backend receives
    // the token as a header on each request instead.
    backendInstance?.setSketchfabToken?.(sketchfabToken);
  },
};
