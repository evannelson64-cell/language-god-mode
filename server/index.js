import { createServer } from 'node:http';
import { readFile, writeFile, stat, mkdir } from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

import { searchAll, resolveKey, resolveQuery, providerStatus } from './providers/index.js';
import { interpret, labelFor, llmEnabled } from './intent.js';
import { enrichVocab, LANGUAGES } from './vocab.js';
import { transcribe, asrConfig } from './asr.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const PUBLIC_DIR = path.join(ROOT, 'public');
const PALACE_DIR = path.join(ROOT, 'palaces');
const ASSET_DIR = path.join(ROOT, 'assets');
const LIBRARY_DIR = path.join(ASSET_DIR, 'library');
const THUMB_DIR = path.join(ASSET_DIR, 'cache', 'thumbs');
const PORT = Number(process.env.PORT || 8090);
const CORS_ORIGINS = (process.env.CORS_ORIGINS || '*').split(',').map((origin) => origin.trim());
const configuredAsrLimit = Number(process.env.ASR_MAX_REQUESTS_PER_MINUTE);
const ASR_MAX_REQUESTS_PER_MINUTE = Number.isInteger(configuredAsrLimit) && configuredAsrLimit > 0
  ? configuredAsrLimit : 12;
const asrRequestWindows = new Map();

const THUMB_HOSTS = new Set([
  'cdn.polyhaven.com',
  'media.sketchfab.com',
  'sketchfab.com',
  'static.sketchfab.com',
]);
const THUMB_EXT = { 'image/png': '.png', 'image/jpeg': '.jpg', 'image/webp': '.webp', 'image/gif': '.gif' };
const ROOM_IDS = new Set(['kitchen', 'bedroom', 'bathroom', 'mansion', 'zoo']);

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.gltf': 'model/gltf+json',
  '.glb': 'model/gltf-binary', '.bin': 'application/octet-stream',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.webp': 'image/webp', '.svg': 'image/svg+xml', '.ico': 'image/x-icon',
  '.gif': 'image/gif',
  '.wasm': 'application/wasm', '.ktx2': 'image/ktx2', '.hdr': 'image/vnd.radiance',
  '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.webm': 'audio/webm',
};

function cors(res, requestOrigin = '') {
  if (!res.hasHeader('Access-Control-Allow-Origin')) {
    if (CORS_ORIGINS.includes('*')) {
      res.setHeader('Access-Control-Allow-Origin', '*');
    } else if (CORS_ORIGINS.includes(requestOrigin)) {
      res.setHeader('Access-Control-Allow-Origin', requestOrigin);
      res.setHeader('Vary', 'Origin');
    }
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'content-type, x-sketchfab-token');
}

function allowAsrRequest(req) {
  const now = Date.now();
  const address = req.socket.remoteAddress || 'unknown';
  let window = asrRequestWindows.get(address);
  if (!window || now - window.startedAt >= 60_000) {
    window = { startedAt: now, requests: 0 };
    asrRequestWindows.set(address, window);
  }
  window.requests += 1;
  return window.requests <= ASR_MAX_REQUESTS_PER_MINUTE;
}

function send(res, status, body, type = 'application/json; charset=utf-8') {
  cors(res);
  res.writeHead(status, { 'content-type': type, 'cache-control': 'no-store' });
  res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
}

async function readBody(req, limit = 25 * 1024 * 1024) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limit) throw new Error('body too large');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

async function readJson(req) {
  return JSON.parse((await readBody(req, 1024 * 1024)).toString('utf8') || '{}');
}

function safeJoin(root, pathname) {
  const decoded = decodeURIComponent(pathname);
  const full = path.normalize(path.join(root, decoded));
  return full.startsWith(root + path.sep) || full === root ? full : null;
}

async function serveFile(res, filePath) {
  try {
    const info = await stat(filePath);
    if (!info.isFile()) return send(res, 404, { error: 'not found' });
    cors(res);
    res.writeHead(200, {
      'content-type': MIME[path.extname(filePath).toLowerCase()] || 'application/octet-stream',
      'content-length': info.size,
      'cache-control': filePath.includes(`${path.sep}cache${path.sep}`)
        ? 'public, max-age=86400' : 'no-cache',
    });
    createReadStream(filePath).pipe(res);
  } catch {
    send(res, 404, { error: 'not found' });
  }
}

async function buildCommand(text, language, history, sketchfabToken = '') {
  const intent = await interpret(text, { language, history });
  const ops = [];
  for (const op of intent.ops) {
    if (op.op === 'place') {
      let asset;
      try {
        asset = await resolveQuery(op.query, { sketchfabToken });
      } catch (err) {
        asset = { name: op.query, license: 'generated', source: 'procedural', kind: 'prop', errors: [err.message] };
      }
      ops.push({ ...enrichVocab(op, language), asset });
    } else {
      ops.push(op);
    }
  }
  return { say: intent.say, ops, engine: intent.engine, llmError: intent.llmError };
}

function sanitizeNumber(value, fallback, min, max) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function sanitizeTransform(transform) {
  const t = transform && typeof transform === 'object' ? transform : {};
  const position = Array.isArray(t.position) && t.position.length === 3
    ? t.position.map((v) => sanitizeNumber(v, 0, -80, 80))
    : null;
  const rotation = Array.isArray(t.rotation) && t.rotation.length === 3
    ? t.rotation.map((v) => sanitizeNumber(v, 0, -Math.PI * 4, Math.PI * 4))
    : [0, 0, 0];
  return {
    position,
    rotation,
    scale: sanitizeNumber(t.scale, 1, 0.05, 20),
  };
}

function sanitizeText(value, max) {
  return String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
}

function sanitizeVocab(vocab) {
  if (!vocab || typeof vocab !== 'object') return null;
  const clean = {
    word: sanitizeText(vocab.word, 120),
    roman: sanitizeText(vocab.roman, 120),
    sentence: sanitizeText(vocab.sentence, 300),
    gloss: sanitizeText(vocab.gloss, 300),
  };
  return Object.values(clean).some(Boolean) ? clean : null;
}

function sanitizeAsset(asset) {
  const a = asset && typeof asset === 'object' ? asset : {};
  const url = String(a.url || '');
  return {
    // Only same-origin asset paths are allowed, so a saved palace can never
    // make the renderer fetch an arbitrary remote model.
    url: url.startsWith('/') && !url.startsWith('//') ? url.slice(0, 2048) : '',
    name: sanitizeText(a.name, 160),
    license: sanitizeText(a.license, 60),
    author: sanitizeText(a.author, 160),
    provider: sanitizeText(a.provider, 60),
    providerLabel: sanitizeText(a.providerLabel, 80),
    kind: sanitizeText(a.kind, 40),
    key: sanitizeText(a.key, 200),
    page: sanitizeText(a.page || a.source, 2048),
    shape: sanitizeText(a.shape, 20) || undefined,
    color: sanitizeText(a.color, 20) || undefined,
  };
}

function sanitizeObject(item) {
  if (!item || typeof item !== 'object') return null;
  const asset = sanitizeAsset(item.asset);
  return {
    query: sanitizeText(item.query || asset.name || 'object', 120),
    room: ROOM_IDS.has(item.room) ? item.room : undefined,
    asset,
    vocab: sanitizeVocab(item.vocab),
    transform: sanitizeTransform(item.transform),
  };
}

function sanitizePalace(payload) {
  if (!payload || typeof payload !== 'object') throw new Error('bad palace');
  const id = String(payload.id || 'demo').replace(/[^a-z0-9_-]/gi, '').slice(0, 48) || 'demo';
  const objects = Array.isArray(payload.objects)
    ? payload.objects.slice(0, 400).map(sanitizeObject).filter(Boolean)
    : [];
  return {
    version: 2,
    id,
    name: String(payload.name || 'Memory Palace').slice(0, 120),
    language: LANGUAGES[payload.language] ? payload.language : 'hi',
    room: ROOM_IDS.has(payload.room) ? payload.room : 'kitchen',
    updated: new Date().toISOString(),
    objects,
  };
}

function serveBuffer(res, buffer, type, cache = 'public, max-age=86400') {
  cors(res);
  res.writeHead(200, {
    'content-type': type,
    'content-length': buffer.length,
    'cache-control': cache,
  });
  res.end(buffer);
}

async function serveThumb(res, rawUrl) {
  let target;
  try {
    target = new URL(rawUrl);
  } catch {
    return send(res, 400, { error: 'bad url' });
  }
  if (target.protocol !== 'https:' || !THUMB_HOSTS.has(target.hostname)) {
    return send(res, 403, { error: 'host not allowed' });
  }

  const hash = createHash('sha1').update(target.href).digest('hex');
  for (const ext of ['.png', '.jpg', '.webp', '.gif']) {
    try {
      return serveBuffer(res, await readFile(path.join(THUMB_DIR, hash + ext)), MIME[ext] || 'application/octet-stream');
    } catch { /* try next extension */ }
  }

  const upstream = await fetch(target.href, {
    signal: AbortSignal.timeout(15000),
    headers: { accept: 'image/*' },
  });
  if (!upstream.ok) return send(res, 502, { error: `thumb ${upstream.status}` });
  const type = (upstream.headers.get('content-type') || '').split(';')[0].trim();
  const ext = THUMB_EXT[type];
  if (!ext) return send(res, 502, { error: 'not an image' });
  const buffer = Buffer.from(await upstream.arrayBuffer());
  if (buffer.length > 4 * 1024 * 1024) return send(res, 502, { error: 'thumb too large' });
  await mkdir(THUMB_DIR, { recursive: true });
  await writeFile(path.join(THUMB_DIR, hash + ext), buffer);
  return serveBuffer(res, buffer, type);
}

async function main() {
  for (const dir of [PALACE_DIR, ASSET_DIR, LIBRARY_DIR, THUMB_DIR]) await mkdir(dir, { recursive: true });

  const server = createServer(async (req, res) => {
    cors(res, req.headers.origin || '');
    const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    const pathname = url.pathname;

    if (req.method === 'OPTIONS') {
      cors(res);
      res.writeHead(204);
      return res.end();
    }

    try {
      const sketchfabToken = String(req.headers['x-sketchfab-token'] || '').trim();
      if (pathname === '/api/config') {
        return send(res, 200, {
          ok: true,
          languages: Object.entries(LANGUAGES).map(([id, v]) => ({ id, ...v })),
          providers: providerStatus(sketchfabToken),
          asr: asrConfig(),
          llm: llmEnabled() ? 'cloud' : 'rules',
        });
      }

      if (pathname === '/api/health') {
        return send(res, 200, {
          ok: true,
          providers: providerStatus(sketchfabToken),
          asr: asrConfig(),
          llm: llmEnabled() ? 'cloud' : 'rules',
        });
      }

      if (pathname === '/api/thumb') {
        const src = url.searchParams.get('url') || '';
        if (!src) return send(res, 400, { error: 'url required' });
        return serveThumb(res, src);
      }

      if (pathname === '/api/search') {
        const q = (url.searchParams.get('q') || '').trim();
        if (!q) return send(res, 400, { error: 'q required' });
        const limit = Math.min(Number(url.searchParams.get('limit') || 24), 48);
        const data = await searchAll(q, { limit, sketchfabToken });
        return send(res, 200, { q, ...data });
      }

      if (pathname === '/api/asset') {
        const key = url.searchParams.get('key') || '';
        const query = url.searchParams.get('q') || url.searchParams.get('name') || '';
        if (!key) return send(res, 400, { error: 'key required' });
        try {
          const asset = await resolveKey(key, { sketchfabToken });
          const vocab = query ? await labelFor(query, url.searchParams.get('language') || 'hi') : null;
          return send(res, 200, { ...asset, key, vocab });
        } catch (err) {
          return send(res, 502, { error: err.message, key, page: url.searchParams.get('page') || '' });
        }
      }

      if (pathname === '/api/label') {
        const q = url.searchParams.get('q') || '';
        if (!q) return send(res, 400, { error: 'q required' });
        const language = LANGUAGES[url.searchParams.get('language')] ? url.searchParams.get('language') : 'hi';
        return send(res, 200, await labelFor(q, language));
      }

      if (pathname === '/api/command' && req.method === 'POST') {
        const body = await readJson(req);
        const text = String(body.text || '').trim();
        if (!text) return send(res, 400, { error: 'text required' });
        const language = LANGUAGES[body.language] ? body.language : 'hi';
        const history = Array.isArray(body.history) ? body.history.slice(-12) : [];
        return send(res, 200, {
          text,
          language,
          ...(await buildCommand(text, language, history, sketchfabToken)),
        });
      }

      if (pathname === '/api/asr' && req.method === 'POST') {
        if (!allowAsrRequest(req)) {
          res.setHeader('retry-after', '60');
          return send(res, 429, { error: 'Too many speech requests. Please wait a minute and try again.' });
        }
        const ext = String(url.searchParams.get('ext') || 'webm').replace(/[^a-z0-9]/gi, '');
        const mime = String(req.headers['content-type'] || 'audio/webm');
        const audio = await readBody(req, 25 * 1024 * 1024);
        if (!audio.length) return send(res, 400, { error: 'empty audio' });
        try {
          const started = Date.now();
          const result = await transcribe(audio, ext, mime);
          return send(res, 200, { ...result, ms: Date.now() - started });
        } catch (err) {
          if (err.code === 'NO_ASR') {
            return send(res, 501, { error: 'No ASR configured', mode: 'browser' });
          }
          throw err;
        }
      }

      if (pathname.startsWith('/api/palace/')) {
        const id = pathname.slice('/api/palace/'.length).replace(/[^a-z0-9_-]/gi, '');
        if (!id) return send(res, 400, { error: 'bad id' });
        const file = path.join(PALACE_DIR, `${id}.json`);
        if (req.method === 'GET') {
          try {
            return send(res, 200, JSON.parse(await readFile(file, 'utf8')));
          } catch {
            return send(res, 404, { error: 'no palace' });
          }
        }
        if (req.method === 'POST') {
          const palace = sanitizePalace(await readJson(req));
          await writeFile(file, JSON.stringify(palace, null, 2));
          return send(res, 200, { ok: true, id: palace.id, objects: palace.objects.length });
        }
      }

      if (pathname.startsWith('/assets/')) {
        const file = safeJoin(ASSET_DIR, pathname.slice('/assets'.length));
        return file ? serveFile(res, file) : send(res, 400, { error: 'bad path' });
      }

      if (pathname.startsWith('/palaces/')) {
        const file = safeJoin(PALACE_DIR, pathname.slice('/palaces'.length));
        return file ? serveFile(res, file) : send(res, 400, { error: 'bad path' });
      }

      const rel = pathname === '/' ? '/index.html' : pathname;
      const file = safeJoin(PUBLIC_DIR, rel);
      return file ? serveFile(res, file) : send(res, 400, { error: 'bad path' });
    } catch (err) {
      console.error(req.method, pathname, err);
      return send(res, 500, { error: err.message });
    }
  });

  server.listen(PORT, '0.0.0.0', () => {
    const lan = Object.values(os.networkInterfaces()).flat()
      .filter((i) => i && !i.internal && i.family === 'IPv4').map((i) => i.address);
    console.log('\n  Language God Mode');
    console.log(`  local:   http://localhost:${PORT}`);
    for (const ip of lan) console.log(`  headset: http://${ip}:${PORT}`);
    const providers = providerStatus().map((p) => `${p.label}${p.enabled ? '' : ' (add key)'}`).join(' · ');
    console.log(`  sources: ${providers}`);
    console.log(`  asr:     ${asrConfig().mode}   llm: ${llmEnabled() ? 'cloud' : 'rules'}\n`);
  });
}

main();
