// Shared Poly Haven search index used by the server and the static build.

export const ALIASES = {
  apple: 'food_apple_01', 'red apple': 'food_apple_01',
  table: 'WoodenTable_01', desk: 'SchoolDesk_01',
  chair: 'WoodenChair_01', seat: 'GreenChair_01',
  sofa: 'Sofa_01', couch: 'Sofa_01',
  banana: 'bananas', bananas: 'bananas',
  lemon: 'lemon', lime: 'food_lime_01', cake: 'carrot_cake',
  avocado: 'food_avocado_01', kiwi: 'food_kiwi_01', onion: 'yellow_onion',
  pear: 'food_pears_asian_01', pomegranate: 'food_pomegranate_01',
  'sweet potato': 'sweet_potato', ginger: 'food_ginger_01',
  'cutting board': 'wooden_cutting_board', shelf: 'Shelf_01',
  nightstand: 'ClassicNightstand_01',
};

const STOP = new Set([
  'a', 'an', 'the', 'some', 'my', 'your', 'this', 'that', 'there', 'here',
  'please', 'put', 'place', 'add', 'spawn', 'create', 'make', 'red', 'blue',
  'green', 'yellow', 'big', 'small', 'little', 'large', 'of', 'with', 'free',
  'model', 'object',
]);

const FOOD = /\b(apple|banana|lemon|lime|cake|avocado|kiwi|onion|pear|pomegranate|potato|ginger|food|fruit|vegetable|bread|cheese)\b/i;

export function tokenize(text) {
  return String(text || '').toLowerCase().replace(/[^a-z0-9\s'-]/g, ' ')
    .split(/\s+/).filter((t) => t && !STOP.has(t));
}

export function createSearchIndex(raw) {
  return Object.entries(raw || {})
    .filter(([, v]) => v && typeof v === 'object')
    .map(([id, v]) => ({
      id,
      name: v.name || id,
      tags: Array.isArray(v.tags) ? v.tags : [],
      categories: Array.isArray(v.categories) ? v.categories : [],
      polycount: Number(v.polycount) || 0,
      authors: v.authors || {},
      thumb: `https://cdn.polyhaven.com/asset_img/thumbs/${id}.png?width=256&height=256`,
      haystack: [v.name, ...(v.tags || []), ...(v.categories || [])].join(' ').toLowerCase(),
    }))
    .filter((e) => e.polycount > 0 && e.polycount <= 90000);
}

export function scoreEntry(query, entry) {
  const tokens = tokenize(query);
  if (!tokens.length) return 0;
  let score = 0;
  for (const token of tokens) {
    if (entry.name.toLowerCase() === token) score += 6;
    else if (entry.name.toLowerCase().includes(token)) score += 4;
    if (entry.tags.includes(token)) score += 3;
    if (entry.categories.includes(token)) score += 2;
    else if (entry.haystack.includes(token)) score += 1;
  }
  if (entry.polycount > 40000) score -= 1;
  return score;
}

export function searchIndex(index, query, limit = 8) {
  const clean = String(query || '').toLowerCase().trim();
  const aliasId = ALIASES[clean];
  const scored = index
    .map((entry) => {
      let score = scoreEntry(clean, entry);
      if (aliasId && entry.id === aliasId) score += 100;
      return { entry, score };
    })
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
  if (aliasId && !scored.some((r) => r.entry.id === aliasId)) {
    const hit = index.find((e) => e.id === aliasId);
    if (hit) scored.unshift({ entry: hit, score: 100 });
  }
  return scored.map((r) => r.entry);
}

export function kindFor(query, name = '') {
  return FOOD.test(`${query} ${name}`) ? 'food' : 'prop';
}

export function colorFor(query) {
  const palette = ['#e0574a', '#e0a33a', '#7ec46b', '#4aa3e0', '#a06be0', '#e06ba8'];
  let h = 0;
  for (const ch of String(query)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return palette[h % palette.length];
}

export function fallback(query) {
  return {
    id: 'procedural',
    name: String(query || 'object'),
    license: 'generated',
    source: 'procedural',
    kind: kindFor(query),
    shape: /table|desk|shelf|sofa|couch/i.test(query) ? 'box' : 'sphere',
    color: colorFor(query),
  };
}
