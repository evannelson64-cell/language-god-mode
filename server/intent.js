// Intent + vocabulary. Cloud LLM when a key is configured; a fast rule parser
// otherwise. The rule parser is shared with the static GitHub Pages build.

import { LANGUAGES, lookupVocab, normalizeQuery } from './vocab.js';
import { clean, parseFallback, normalizeOps } from '../public/src/shared/intent.js';

export { parseFallback, normalizeOps };

const BASE_URL = (process.env.LLM_BASE_URL || '').replace(/\/$/, '');
const API_KEY = process.env.LLM_API_KEY || '';
const MODEL = process.env.LLM_MODEL || 'llama-3.3-70b-versatile';
const TIMEOUT_MS = Number(process.env.LLM_TIMEOUT_MS || 20000);

export function llmEnabled() {
  return Boolean(BASE_URL && API_KEY);
}

async function chat(messages, { timeout = TIMEOUT_MS } = {}) {
  const body = { model: MODEL, messages, temperature: 0.2, response_format: { type: 'json_object' } };
  let res = await fetch(`${BASE_URL}/chat/completions`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${API_KEY}`, 'content-type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeout),
  });
  // Some OpenAI-compatible endpoints reject response_format; retry plain.
  if (res.status === 400) {
    delete body.response_format;
    res = await fetch(`${BASE_URL}/chat/completions`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${API_KEY}`, 'content-type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeout),
    });
  }
  if (!res.ok) {
    const detail = await res.text().catch(() => '');
    throw new Error(`LLM ${res.status}: ${detail.slice(0, 160)}`);
  }
  const data = await res.json();
  const content = data?.choices?.[0]?.message?.content;
  if (!content) throw new Error('empty LLM response');
  const json = content.match(/\{[\s\S]*\}/);
  return JSON.parse(json ? json[0] : content);
}

export async function interpret(text, { language = 'hi', history = [] } = {}) {
  const fallback = parseFallback(text);
  if (!llmEnabled()) return { ...fallback, engine: 'rules' };

  const lang = LANGUAGES[language] || LANGUAGES.hi;
  const recent = (history || []).slice(-8).join(', ') || '(empty palace)';
  try {
    const payload = await chat([
      {
        role: 'system',
        content: `You are God Mode, the director of a VR memory palace for learning ${lang.name}.
Turn the user's spoken command into JSON only. Schema: {"say":"short sentence","ops":[...]}.
Allowed ops:
- {"op":"place","query":"short English noun phrase","at":"current","word":"${lang.name} word in ${lang.script}","roman":"Latin pronunciation","sentence":"${lang.name} example sentence","gloss":"English translation"}
- {"op":"set_room","room":"kitchen|bedroom|bathroom|mansion|zoo"}
- {"op":"scale","factor":1.2} | {"op":"rotate","degrees":45} | {"op":"delete"}
- {"op":"next_locus"} | {"op":"undo"} | {"op":"clear"} | {"op":"save"} | {"op":"move"} | {"op":"recenter"}
- {"op":"new_room","name":"short name"}
Objects already in the palace: ${recent}
Use place for anything the user wants to appear, max 4. Fill word, roman, sentence, gloss every time.
If the command is not actionable, return {"say":"","ops":[]}.`,
      },
      { role: 'user', content: clean(text, 400) },
    ]);
    const normalized = normalizeOps(payload);
    if (normalized?.ops.length) return { ...normalized, engine: 'llm' };
  } catch (err) {
    return { ...fallback, engine: 'rules', llmError: err.message };
  }
  return { ...fallback, engine: 'rules' };
}

// Vocabulary for a direct search-and-place: dictionary first, cloud LLM if the
// noun is not in the starter dictionary. Always resolves quickly.
export async function labelFor(query, language = 'hi') {
  const q = normalizeQuery(query);
  const known = lookupVocab(language, q);
  if (known) return known;
  if (!llmEnabled()) return { word: '', roman: '', sentence: '', gloss: '' };

  const lang = LANGUAGES[language] || LANGUAGES.hi;
  try {
    const payload = await chat([
      {
        role: 'system',
        content: `Return JSON only: {"word":"${lang.name} noun in ${lang.script}","roman":"Latin pronunciation","sentence":"one natural ${lang.name} sentence using it","gloss":"English translation of the sentence"}. The noun is "${q}".`,
      },
      { role: 'user', content: q },
    ], { timeout: 12000 });
    return {
      word: clean(payload.word, 120),
      roman: clean(payload.roman, 120),
      sentence: clean(payload.sentence, 240),
      gloss: clean(payload.gloss, 240),
    };
  } catch {
    return { word: '', roman: '', sentence: '', gloss: '' };
  }
}
