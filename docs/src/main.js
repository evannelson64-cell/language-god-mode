import { World } from './world.js?v=22';
import { createUI } from './ui.js?v=22';
import { Voice } from './voice.js?v=22';
import { api } from './api.js?v=22';

const params = new URLSearchParams(location.search);

const state = {
  language: params.get('lang') || 'hi',
  palaceId: (params.get('palace') || 'demo').replace(/[^a-z0-9_-]/gi, ''),
  palace: { id: 'demo', name: 'Hindi Starter Palace', language: 'hi', room: 'kitchen', objects: [] },
  history: [],
  config: null,
};

const TTS_LANG = { hi: 'hi-IN', es: 'es-ES', fr: 'fr-FR' };
const QUICK_WORDS = ['apple', 'banana', 'cake', 'chair', 'table', 'lamp'];

let world = null;
let voice = null;
let ui = null;
let voiceStarting = false;
let pendingStop = false;
let quickLoading = false;
let voiceSession = 0;
let activeVoiceSession = 0;
let searchSequence = 0;

const ttsLang = () => TTS_LANG[state.language] || 'hi-IN';

function speak(text, kind = 'word') {
  if (!text || !voice) return;
  voice.speak(text, kind === 'english' ? 'en-US' : ttsLang());
}

async function showQuickPalette() {
  if (!world || quickLoading) return;
  quickLoading = true;
  try {
    const found = await Promise.all(QUICK_WORDS.map(async (word) => {
      try {
        const data = await api.search(word, 2);
        return data.results?.find((result) => result.downloadable) || data.results?.[0] || null;
      } catch {
        return null;
      }
    }));
    const results = [];
    const seen = new Set();
    for (const result of found) {
      if (result && !seen.has(result.key)) {
        seen.add(result.key);
        results.push(result);
      }
    }
    if (!results.length) {
      ui.toast('Quick add is empty — search for an object instead.', 'bad');
      return;
    }
    if (world.isPresenting()) world.showSpatialResults(results, (result) => placeResult(result));
    else ui.showResults('Quick add', results);
  } finally {
    quickLoading = false;
  }
}

function saveAsset(merged, result) {
  return {
    url: merged.url,
    name: merged.name || result?.name || 'object',
    license: merged.license || result?.license || 'free',
    author: merged.author || result?.author || '',
    provider: merged.provider || result?.provider || '',
    providerLabel: merged.providerLabel || result?.providerLabel || '',
    kind: merged.kind || result?.kind || 'prop',
    key: merged.key || result?.key || '',
    page: result?.page || merged.source || '',
    shape: merged.shape,
    color: merged.color,
  };
}

function commitRecord(record) {
  if (!record?.item) return;
  if (!state.palace.objects.includes(record.item)) state.palace.objects.push(record.item);
  state.history.push(record.item.query);
  state.palace.room = record.item.room || world.roomId;
  ui.setInfo(record.item);
  if (record.item.vocab?.word) speak(record.item.vocab.word);
}

function forgetRecord(record) {
  const index = state.palace.objects.indexOf(record?.item);
  if (index >= 0) state.palace.objects.splice(index, 1);
}

ui = createUI({
  onSearch: (q) => doSearch(q),
  onPick: (result) => placeResult(result),
  onSpeakEnglish: (text) => speak(text, 'english'),
  onSpeakWord: (word) => speak(word),
  onSpeakSentence: (sentence) => speak(sentence, state.language),
  onMicStart: () => startVoice(),
  onMicEnd: () => stopVoice(),
  onSketchfabToken: async (token) => {
    if (api.isStatic()) {
      return {
        ok: false,
        message: 'First open Pages with your HTTPS API URL using ?api=https://<your-service>.onrender.com.',
      };
    }
    api.setSketchfabToken(token);
    try {
      const result = await api.search('chair', 1);
      const provider = result.providers?.find((item) => item.id === 'sketchfab');
      const warning = result.warnings?.find((item) => item.startsWith('Sketchfab:'));
      if (!provider?.enabled || warning) throw new Error(warning || 'Sketchfab did not accept the token.');
      return { ok: true, message: 'Sketchfab connected successfully for this tab. Reloading clears the token.' };
    } catch (err) {
      api.setSketchfabToken('');
      return { ok: false, message: `Sketchfab connection failed: ${err.message}` };
    }
  },
  onClearSketchfabToken: () => {
    api.setSketchfabToken('');
    const serverToken = state.config?.providers?.find((provider) => provider.id === 'sketchfab')?.enabled;
    return {
      ok: true,
      message: serverToken ? 'Browser token cleared; server token is still active.' : 'Browser token cleared.',
    };
  },
  onRoom: (roomId) => changeRoom(roomId),
  onMode: (mode) => world?.selectMode(mode),
  onScale: (factor) => world?.scaleSelected(factor),
  onRotate: (degrees) => world?.rotateSelected(degrees),
  onDelete: () => world?.deleteSelected(),
  onAction: (action) => {
    if (action === 'undo') doUndo();
    else if (action === 'save') doSave();
    else if (action === 'clear') doClear();
    else if (action === 'recenter') doRecenter();
    else if (action === 'quick') showQuickPalette();
  },
  onStatus: (text, tone) => world?.setStatus(text, tone),
  onCheckApi: async () => {
    await api.health();
    return `${api.connectionName()} connected successfully.`;
  },
});

function setModeBadge() {
  const mode = state.config?.asr?.mode;
  if (mode === 'browser') document.title = 'Language God Mode — browser voice';
}

async function doSearch(query, session = null) {
  const q = String(query || '').trim();
  if (!q) return;
  if (session === null) voiceSession++;
  const request = ++searchSequence;
  world?.prepareForSearch();
  ui.setSearchValue(q);
  ui.setBusy(true);
  world?.setStatus(state.config?.static
    ? `Searching Poly Haven for “${q}”…`
    : `Searching Poly Haven, Sketchfab and your library for “${q}”…`, 'busy');
  try {
    const data = await api.search(q);
    if (request !== searchSequence || (session !== null && session !== voiceSession)) return;
    const presenting = world?.isPresenting();
    if (presenting) ui.hideResults();
    else ui.showResults(q, data.results, data.warnings, data.providers || []);
    const text = data.results.length
      ? `Found ${data.results.length} free models for “${q}”. Pick one, then click a surface.`
      : `No free models found for “${q}”.`;
    world?.setStatus(text, data.results.length ? 'ready' : 'error');
    if (!data.results.length) ui.toast('Nothing matched. Try a simpler noun, or drop a .glb into assets/library/.', 'bad');
    if (data.results.length && presenting) {
      world.showSpatialResults(data.results, (result) => placeResult(result));
    }
  } catch (err) {
    if (request !== searchSequence || (session !== null && session !== voiceSession)) return;
    ui.toast(err.message || 'Search failed.', 'bad');
    world?.setStatus(err.message || 'Search failed.', 'error');
  } finally {
    if (request === searchSequence) ui.setBusy(false);
  }
}

async function placeResult(result) {
  try {
    const asset = await api.asset(result, state.language);
    const merged = {
      ...asset,
      key: result.key,
      provider: result.provider,
      providerLabel: result.providerLabel,
      license: asset.license || result.license,
      author: asset.author || result.author,
      kind: asset.kind || result.kind,
    };
    const candidate = {
      asset: saveAsset(merged, result),
      vocab: asset.vocab || null,
      query: result.name,
    };
    await world.beginPlacement(candidate);
    ui.toast('Move over a surface and click (or trigger) to place. Esc cancels.', 'good');
  } catch (err) {
    ui.toast(err.message || 'Could not load that model.', 'bad');
    world?.setStatus(err.message || 'Could not load that model.', 'error');
  }
}

function changeRoom(roomId) {
  if (!world) return;
  world.setRoom(roomId);
  const preset = world.room?.preset;
  if (preset) ui.toast(`${preset.emoji} ${preset.label} — ${preset.hint}`);
}

function doUndo() {
  const record = world?.lastRecord();
  if (!record) {
    ui.toast('Nothing to undo in this room.');
    return;
  }
  const name = record.item?.query || 'the last object';
  world.removeRecord(record);
  ui.toast(`Removed ${name}.`);
  world.setStatus('Removed the last object.', 'ready');
}

function doClear() {
  const count = state.palace.objects.filter((item) => (item.room || 'kitchen') === world?.roomId).length;
  if (!count) {
    ui.toast('This room is already empty.');
    return;
  }
  if (!window.confirm(`Clear ${count} object${count === 1 ? '' : 's'} from this room?`)) return;
  world.clearCurrentRoom();
  ui.setInfo(null);
  ui.toast('Room cleared.');
}

function doRecenter() {
  if (!world) return;
  if (world.isPresenting()) {
    world.recenterXR();
    world.setStatus('Room reset to its starting position.', 'ready');
  } else {
    world.resetView();
    ui.toast('View reset.');
  }
}

async function doSave() {
  try {
    const result = await api.savePalace({
      ...state.palace,
      id: state.palaceId,
      language: state.language,
      room: world?.roomId || state.palace.room || 'kitchen',
    });
    ui.toast(`Saved ${result.objects} object${result.objects === 1 ? '' : 's'} ${api.isStatic() ? 'in this browser' : `to palaces/${state.palaceId}.json`}`, 'good');
    world.setStatus(api.isStatic()
      ? `Palace saved in this browser (${result.objects} object${result.objects === 1 ? '' : 's'}).`
      : `Palace saved to palaces/${state.palaceId}.json.`, 'ready');
  } catch (err) {
    ui.toast(err.message || 'Save failed.', 'bad');
  }
}

const ROOM_ALIASES = {
  kitchen: 'kitchen', cook: 'kitchen', cooking: 'kitchen',
  bedroom: 'bedroom', bed: 'bedroom',
  bathroom: 'bathroom', bath: 'bathroom', toilet: 'bathroom',
  mansion: 'mansion', hall: 'mansion', living: 'mansion', ballroom: 'mansion',
  zoo: 'zoo', animals: 'zoo', outside: 'zoo', garden: 'zoo',
};

async function executeOps(ops, say) {
  if (say) world.setStatus(say, 'ready');
  for (const op of ops) {
    if (op.op === 'place') {
      const asset = { ...op.asset, key: op.asset?.key };
      const record = await world.addObject({ asset, vocab: op.vocab, query: op.query }, { select: true });
      commitRecord(record);
    } else if (op.op === 'set_room') {
      const id = ROOM_ALIASES[String(op.room || op.name || '').toLowerCase()] || op.room || 'kitchen';
      changeRoom(id);
    } else if (op.op === 'scale') {
      const factor = Number(op.factor) || (op.direction === 'smaller' ? 0.85 : 1.15);
      if (world.scaleSelected(factor)) {
        ui.toast(`Scaled to ${Math.round(world.selected.group.scale.x * 100)}%.`);
      } else ui.toast('Select an object first.');
    } else if (op.op === 'rotate') {
      const degrees = Number(op.degrees ?? op.angle) || (op.direction === 'left' ? -45 : 45);
      if (world.rotateSelected(degrees) !== null) {
        ui.toast(`Turned ${degrees > 0 ? 'right' : 'left'}.`);
      } else ui.toast('Select an object first.');
    } else if (op.op === 'delete') {
      const record = world.deleteSelected();
      ui.toast(record ? 'Deleted.' : 'Select an object first.');
    } else if (op.op === 'undo') doUndo();
    else if (op.op === 'clear') doClear();
    else if (op.op === 'save') await doSave();
    else if (op.op === 'recenter') doRecenter();
    else if (op.op === 'next_locus') world.cycleRoom(1);
    else if (op.op === 'move') {
      if (world.selected) world.selectMode('translate');
      else ui.toast('Select an object first.');
    }
  }
}

async function handleVoiceText(text, session) {
  if (session !== voiceSession) return;
  const transcript = String(text || '').trim();
  if (!transcript) return;
  ui.setSearchValue(transcript);
  world.setStatus(`“${transcript}”`, 'ready');

  const t = transcript.toLowerCase().replace(/[.!?]+$/, '').trim();
  const commandish = /^(put|place|add|spawn|create|make|go|switch|open|move|rotate|turn|scale|resize|delete|remove|undo|clear|save|recenter|reset|next)\b/.test(t);

  if (commandish) {
    world.setStatus('Directing…', 'busy');
    try {
      const command = await api.command(transcript, state.language, state.history.slice(-8));
      if (session !== voiceSession) return;
      if (command.ops?.length) {
        await executeOps(command.ops, command.say);
        return;
      }
      if (command.say) ui.toast(command.say);
    } catch (err) {
      ui.toast(err.message, 'bad');
    }
  }

  // Everything else is a search phrase: show the picker rather than guessing.
  await doSearch(transcript, session);
}

async function startVoice() {
  if (!voice || voice.busy || voiceStarting) return;
  if (!voice.supported) {
    ui.toast('Voice recognition is unavailable. Configure the HTTPS speech backend, or use Quick add.', 'bad');
    if (world?.isPresenting()) showQuickPalette();
    return;
  }
  activeVoiceSession = ++voiceSession;
  searchSequence++;
  ui.setBusy(false);
  if (world?.isPresenting()) world.hideSpatialResults();
  voiceStarting = true;
  try {
    await voice.start();
    ui.setListening(true);
    world.setXRVoiceState(true);
    world.setStatus('Listening… release to place.', 'listening');
  } catch (err) {
    pendingStop = false;
    world?.setXRVoiceState(false);
    ui.toast(err.message || 'Could not start the microphone.', 'bad');
    world.setStatus(err.message || 'Microphone unavailable.', 'error');
  } finally {
    voiceStarting = false;
  }
  if (pendingStop && voice.busy) {
    pendingStop = false;
    stopVoice();
  }
}

async function stopVoice() {
  if (!voice) return;
  if (voiceStarting) {
    pendingStop = true;
    return;
  }
  if (!voice.busy) return;
  const session = activeVoiceSession;
  ui.setListening(false);
  world?.setXRVoiceState(false);
  world.setStatus('Transcribing…', 'busy');
  try {
    const text = await voice.stop();
    if (session !== voiceSession) return;
    if (!text) {
      ui.toast('I did not catch that. Hold a little longer, closer to the mic.', 'bad');
      world.setStatus('I did not catch that.', 'error');
      return;
    }
    await handleVoiceText(text, session);
  } catch (err) {
    ui.toast(err.message || 'Transcription failed.', 'bad');
    world.setStatus(err.message || 'Transcription failed.', 'error');
  }
}

async function loadPalace() {
  try {
    const palace = await api.loadPalace(state.palaceId);
    state.palace = {
      ...palace,
      room: palace.room || 'kitchen',
      objects: Array.isArray(palace.objects) ? palace.objects : [],
    };
    state.language = palace.language || state.language;
    ui.setLanguage(state.config?.languages?.find((l) => l.id === state.language)?.name || 'Hindi');

    const room = state.palace.room || 'kitchen';
    world.setRoom(room);
    ui.setRoom(world.roomId);

    let count = 0;
    let last = null;
    for (let i = 0; i < state.palace.objects.length; i++) {
      const item = state.palace.objects[i];
      if (!item?.asset) continue;
      const record = await world.addObject(item);
      // Keep the palace list pointing at the live item so transforms and
      // deletions made in the scene persist on save.
      state.palace.objects[i] = record.item;
      last = record.item;
      count++;
    }
    if (last) ui.setInfo(last);
    if (count) {
      world.setStatus(`Loaded “${palace.name}” with ${count} object${count === 1 ? '' : 's'}.`, 'ready');
      ui.toast(`Loaded ${count} saved object${count === 1 ? '' : 's'}.`);
    }
  } catch (err) {
    if (err.status !== 404) console.warn('palace load failed', err);
  }
}

function wireKeyboard() {
  const typing = () => {
    const tag = document.activeElement?.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || ui.isDialogOpen();
  };

  window.addEventListener('keydown', (e) => {
    if (typing()) return;
    if (e.code === 'Space' && !e.repeat) {
      e.preventDefault();
      startVoice();
      return;
    }
    if (e.key === 'Escape') {
      if (world.placement) world.cancelPlacement();
      else if (!ui.isDialogOpen()) {
        ui.hideResults();
        world.deselect();
      }
      return;
    }
    if (e.key === '1') world.selectMode('translate');
    else if (e.key === '2') world.selectMode('rotate');
    else if (e.key === '3') world.selectMode('scale');
    else if (e.key === 'Delete' || e.key === 'Backspace') world.deleteSelected();
    else if (e.key === 'u' || e.key === 'U') doUndo();
    else if (e.key === 's' || e.key === 'S') doSave();
    else if (e.key === 'r' || e.key === 'R') doRecenter();
    else if (e.key === ']') world.cycleRoom(1);
    else if (e.key === '[') world.cycleRoom(-1);
  });

  window.addEventListener('keyup', (e) => {
    if (e.code === 'Space' && !typing()) {
      e.preventDefault();
      stopVoice();
    }
  });
}

async function boot() {
  try {
    state.config = await api.config();
    const known = state.config.languages?.find((l) => l.id === state.language);
    if (!known) state.language = 'hi';
    const language = state.config.languages?.find((l) => l.id === state.language) || { name: 'Hindi' };
    ui.setLanguage(language.name);
    ui.setConfig(state.config);
    ui.setSources(state.config);
    setModeBadge();

    voice = new Voice({
      ...state.config,
      transcribe: api.transcribe,
      onBusyChange: (busy) => world?.setXRVoiceState(busy),
    });
    ui.setVoiceSupported(voice.supported);

    const canvas = document.getElementById('scene');
    world = new World(canvas, {
      onSearch: (query) => doSearch(query),
      onSelectStart: () => startVoice(),
      onSelectEnd: () => stopVoice(),
      onSpeak: (text) => speak(text),
      onQuickPalette: () => showQuickPalette(),
      canVoice: () => Boolean(voice?.supported),
      onPlace: (record) => commitRecord(record),
      onDelete: (record) => {
        forgetRecord(record);
        ui.setInfo(null);
      },
      onSelection: (record) => {
        ui.setSelection(record?.item || null);
        if (record) ui.setInfo(record.item);
      },
      onRoom: (roomId) => {
        state.palace.room = roomId;
        ui.setRoom(roomId);
      },
    });
    window.__lgm = { world, state, voice, ui, api };
    ui.setRoom(world.roomId);

    await loadPalace();
    wireKeyboard();

    // Ask for the microphone once, on the first real interaction, so the
    // permission prompt is not swallowed by a session.
    if (state.config.asr?.mode !== 'browser') {
      const prime = async () => {
        try {
          const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
          stream.getTracks().forEach((track) => track.stop());
        } catch { /* user can still grant it on first use */ }
      };
      window.addEventListener('pointerdown', prime, { once: true });
    }

    const bootEl = document.getElementById('boot');
    bootEl?.classList.add('gone');
    if (bootEl) setTimeout(() => bootEl.remove(), 700);
    world.setStatus('Pick a room, search for a free object, then place it on any surface.', 'ready');
  } catch (err) {
    console.error(err);
    const boot = document.getElementById('boot');
    if (boot) boot.textContent = `Could not start: ${err.message}`;
  }
}

boot();
