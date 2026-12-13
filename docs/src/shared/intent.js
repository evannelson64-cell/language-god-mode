// Shared rule parser. The server uses it as the offline fallback in front of a
// cloud LLM; the static build uses it directly.

export const OPS = new Set([
  'place', 'next_locus', 'new_room', 'undo', 'clear', 'save', 'move',
  'set_room', 'scale', 'rotate', 'delete',
]);

export const ROOM_ALIASES = {
  kitchen: 'kitchen', cook: 'kitchen', cooking: 'kitchen',
  bedroom: 'bedroom', bed: 'bedroom',
  bathroom: 'bathroom', bath: 'bathroom', toilet: 'bathroom',
  mansion: 'mansion', hall: 'mansion', living: 'mansion', ballroom: 'mansion',
  zoo: 'zoo', animals: 'zoo', outside: 'zoo', garden: 'zoo',
};

export function clean(value, max = 200) {
  return String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
}

export function canonicalRoom(value) {
  return ROOM_ALIASES[clean(value, 40).toLowerCase()] || null;
}

export function parseFallback(input) {
  const raw = clean(input, 300).toLowerCase();
  const text = raw.replace(/[.!?]+$/, '').replace(/^(hey |ok |okay )?god mode[, ]*/i, '');

  if (/^(next|next one|next locus|advance|continue)$/.test(text)) {
    return { say: 'Next room.', ops: [{ op: 'next_locus' }] };
  }
  if (/^(save|save palace|remember this)$/.test(text)) {
    return { say: 'Palace saved.', ops: [{ op: 'save' }] };
  }
  if (/^(undo|undo that|take it back|put it back)$/.test(text)) {
    return { say: 'Removed.', ops: [{ op: 'undo' }] };
  }
  if (/^(clear|clear all|start over|empty the palace)$/.test(text)) {
    return { say: 'Palace cleared.', ops: [{ op: 'clear' }] };
  }
  if (/^(recenter|re-centre|centre me|reset view|reset)$/.test(text)) {
    return { say: 'Re-centred.', ops: [{ op: 'recenter' }] };
  }

  const deleteMatch = text.match(/^(?:delete|remove)\s+(?:it|this|that|the object)$/);
  if (deleteMatch) {
    return { say: 'Deleted.', ops: [{ op: 'delete' }] };
  }

  const roomMatch = text.match(/^(?:go|switch|move|take me)\s+(?:to\s+)?(?:the\s+)?([a-z]+)(?:\s+room)?$/)
    || text.match(/^open\s+(?:the\s+)?([a-z]+)(?:\s+room)?$/);
  if (roomMatch) {
    const room = canonicalRoom(roomMatch[1]);
    if (room) return { say: `Opening the ${room}.`, ops: [{ op: 'set_room', room }] };
  }

  const scaleMatch = text.match(/^(?:(?:make|scale)\s+(?:it|this|that)\s+)?(bigger|larger|huge|smaller|littler|tiny)$/)
    || text.match(/^scale\s+(up|down)$/);
  if (scaleMatch) {
    const smaller = /small|little|tiny|down/.test(scaleMatch[1]);
    return { say: smaller ? 'Smaller.' : 'Bigger.', ops: [{ op: 'scale', factor: smaller ? 0.82 : 1.22, direction: smaller ? 'smaller' : 'bigger' }] };
  }

  const rotateMatch = text.match(/^(?:rotate|turn|spin)\s*(?:it|this|that)?\s*(?:(left|right|around))?$/);
  if (rotateMatch) {
    const degrees = rotateMatch[1] === 'left' ? -45 : rotateMatch[1] === 'around' ? 180 : 45;
    return { say: rotateMatch[1] === 'left' ? 'Turning left.' : 'Turning right.', ops: [{ op: 'rotate', degrees, direction: rotateMatch[1] || 'right' }] };
  }

  const room = text.match(/^(?:new|another|make a|create a|open a)\s+room(?:\s+(?:called|named))?\s*(.*)$/);
  if (room) {
    return { say: `New room${room[1] ? ' ' + room[1] : ''}.`, ops: [{ op: 'new_room', name: clean(room[1] || 'room') }] };
  }

  const place = text.match(/^(?:put|place|add|spawn|create|make)\s+(.+)$/);
  if (place) {
    let rest = place[1].trim();
    const at = rest.match(/\s+(?:on|at|in front of|next to|beside|near|above|under)\s+(?:the\s+)?(.+)$/);
    let query = at ? rest.slice(0, at.index) : rest;
    query = query.replace(/^(?:a|an|the|some)\s+/, '').replace(/\s+(?:here|there|please)$/, '').trim();
    if (!query) return { say: "I didn't catch the object.", ops: [] };
    return { say: `Placing ${query}.`, ops: [{ op: 'place', query, at: at ? clean(at[1]) : 'current' }] };
  }

  return { say: '', ops: [] };
}

export function normalizeOps(payload) {
  if (!payload || typeof payload !== 'object') return null;
  const raw = Array.isArray(payload.ops) ? payload.ops : null;
  if (!raw) return null;
  const ops = [];
  for (const item of raw.slice(0, 6)) {
    if (!item || typeof item !== 'object') continue;
    const op = clean(item.op, 30);
    if (!OPS.has(op)) continue;
    if (op === 'place') {
      const query = clean(item.query || item.object || item.name, 80);
      if (!query) continue;
      ops.push({
        op: 'place', query, at: clean(item.at || 'current', 80),
        word: clean(item.word, 120), roman: clean(item.roman || item.romanization, 120),
        sentence: clean(item.sentence, 240), gloss: clean(item.gloss || item.translation, 240),
      });
    } else if (op === 'new_room') {
      ops.push({ op, name: clean(item.name || 'room', 80) });
    } else if (op === 'set_room') {
      const room = canonicalRoom(item.room || item.name);
      if (!room) continue;
      ops.push({ op, room });
    } else if (op === 'scale') {
      const direction = clean(item.direction, 20).toLowerCase();
      const raw = Number(item.factor ?? item.amount);
      const factor = Number.isFinite(raw) ? Math.min(3, Math.max(0.25, raw)) : (direction === 'smaller' ? 0.82 : 1.22);
      ops.push({ op, factor, direction: direction || (factor < 1 ? 'smaller' : 'bigger') });
    } else if (op === 'rotate') {
      const direction = clean(item.direction, 20).toLowerCase();
      const raw = Number(item.degrees ?? item.angle);
      const degrees = Number.isFinite(raw) ? Math.max(-360, Math.min(360, raw)) : (direction === 'left' ? -45 : 45);
      ops.push({ op, degrees, direction: direction || (degrees < 0 ? 'left' : 'right') });
    } else {
      ops.push({ op });
    }
  }
  return { say: clean(payload.say || '', 240), ops };
}
