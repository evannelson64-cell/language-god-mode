// Speech to text. Cloud first (fast, no local model), browser fallback, and
// local Whisper only if you explicitly opt in.
//
// Cloud env:
//   ASR_BASE_URL=https://api.groq.com/openai/v1
//   ASR_API_KEY=...
//   ASR_MODEL=whisper-large-v3-turbo
//
// Local opt-in:
//   ASR_ALLOW_LOCAL=1  (uses the `whisper` CLI)

import { spawn } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

const BASE_URL = (process.env.ASR_BASE_URL || '').replace(/\/$/, '');
const API_KEY = process.env.ASR_API_KEY || '';
const CLOUD_MODEL = process.env.ASR_MODEL || 'whisper-large-v3-turbo';
const LOCAL_MODEL = process.env.WHISPER_MODEL || 'base.en';
const TIMEOUT_MS = Number(process.env.ASR_TIMEOUT_MS || 60000);

export function asrMode() {
  if (API_KEY && BASE_URL) return 'cloud';
  if (process.env.ASR_ALLOW_LOCAL === '1') return 'local';
  return 'browser';
}

export function asrConfig() {
  const mode = asrMode();
  if (mode === 'browser') return { mode };
  return { mode, model: mode === 'cloud' ? CLOUD_MODEL : LOCAL_MODEL };
}

async function cloudTranscribe(buffer, ext, mime) {
  const form = new FormData();
  form.append('file', new Blob([buffer], { type: mime }), `clip.${ext}`);
  form.append('model', CLOUD_MODEL);
  form.append('response_format', 'json');
  if (process.env.ASR_LANGUAGE) form.append('language', process.env.ASR_LANGUAGE);

  const res = await fetch(`${BASE_URL}/audio/transcriptions`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${API_KEY}` },
    body: form,
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => '');
    throw new Error(`ASR ${res.status}: ${detail.slice(0, 200)}`);
  }
  const data = await res.json();
  return String(data.text || '').trim();
}

function run(cmd, args, timeoutMs) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { stdio: ['ignore', 'pipe', 'pipe'] });
    let err = '';
    const timer = setTimeout(() => {
      child.kill('SIGKILL');
      reject(new Error('whisper timed out'));
    }, timeoutMs);
    child.stderr.on('data', (d) => (err += d));
    child.on('error', (e) => {
      clearTimeout(timer);
      reject(e);
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      if (code === 0) resolve();
      else reject(new Error(`whisper exited ${code}: ${err.slice(-300)}`));
    });
  });
}

async function localTranscribe(buffer, ext) {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'lgm-asr-'));
  const input = path.join(dir, `clip.${ext}`);
  try {
    await writeFile(input, buffer);
    await run(
      process.env.WHISPER_BIN || 'whisper',
      [
        input, '--model', LOCAL_MODEL, '--language', process.env.WHISPER_LANGUAGE || 'en',
        '--task', 'transcribe', '--output_format', 'json', '--output_dir', dir,
        '--fp16', 'False', '--verbose', 'False',
      ],
      TIMEOUT_MS,
    );
    const parsed = JSON.parse(await readFile(path.join(dir, 'clip.json'), 'utf8'));
    return String(parsed.text || '').trim();
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => {});
  }
}

export async function transcribe(buffer, ext = 'webm', mime = 'audio/webm') {
  const mode = asrMode();
  if (mode === 'cloud') return { text: await cloudTranscribe(buffer, ext, mime), mode };
  if (mode === 'local') return { text: await localTranscribe(buffer, ext), mode };
  const err = new Error('No ASR configured');
  err.code = 'NO_ASR';
  throw err;
}
