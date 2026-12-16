import { ROOMS, ROOM_ORDER } from './rooms.js';

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}

function thumbUrl(url) {
  // Remote thumbnails are already HTTPS and CORS-friendly. Loading them
  // directly keeps the static build working without the /api/thumb proxy.
  return url || '';
}

export function createUI(handlers = {}) {
  const $ = (id) => document.getElementById(id);
  const ui = {
    search: $('search'),
    go: $('go'),
    mic: $('mic'),
    grid: $('grid'),
    results: $('results'),
    resultsTitle: $('results-title'),
    resultsSub: $('results-sub'),
    providerDebug: $('provider-debug'),
    placeFirst: $('place-first'),
    closeResults: $('close-results'),
    info: $('info-card'),
    infoEn: $('info-en'),
    word: $('word'),
    roman: $('roman'),
    sentence: $('sentence'),
    gloss: $('gloss'),
    credit: $('credit'),
    speakEnglish: $('speak-english'),
    speakWord: $('speak-word'),
    speakSentence: $('speak-sentence'),
    staticNote: $('static-note'),
    checkApiConnection: $('check-api-connection'),
    apiConnectionStatus: $('api-connection-status'),
    roomBadge: $('room-badge'),
    roomTabs: $('room-tabs'),
    transformBar: $('transform-bar'),
    transformName: $('transform-name'),
    lang: $('lang-badge'),
    toast: $('toast'),
    sources: $('sources'),
    configBtn: $('config-btn'),
    configDialog: $('config-dialog'),
    closeConfig: $('close-config'),
    providerList: $('provider-list'),
    sketchfabTokenForm: $('sketchfab-token-form'),
    sketchfabToken: $('sketchfab-token'),
    clearSketchfabToken: $('clear-sketchfab-token'),
    sketchfabTokenStatus: $('sketchfab-token-status'),
  };

  let results = [];
  let toastTimer = 0;
  let currentRoom = 'kitchen';
  let staticMode = false;
  let configSnapshot = null;
  let localSketchfabEnabled = false;

  const toast = (message, tone = '') => {
    clearTimeout(toastTimer);
    ui.toast.textContent = message;
    ui.toast.className = `toast ${tone}`.trim();
    ui.toast.classList.remove('hidden');
    toastTimer = setTimeout(() => ui.toast.classList.add('hidden'), 4200);
  };

  const setBusy = (busy) => {
    ui.go.disabled = busy;
    ui.go.textContent = busy ? 'Searching…' : 'Search';
  };

  const setListening = (live) => {
    ui.mic.classList.toggle('live', live);
    ui.mic.setAttribute('aria-pressed', String(live));
  };

  const setVoiceSupported = (supported) => {
    ui.mic.disabled = !supported;
    ui.mic.title = supported
      ? 'Hold to speak'
      : 'Voice input is unavailable in this browser — use Quick add or type';
    ui.mic.setAttribute('aria-label', ui.mic.title);
  };

  const buildRoomTabs = () => {
    ui.roomTabs.replaceChildren();
    for (const id of ROOM_ORDER) {
      const room = ROOMS[id];
      const button = el('button', 'room-tab');
      button.type = 'button';
      button.dataset.room = id;
      button.title = room.hint;
      button.append(el('span', 'room-emoji', room.emoji), el('span', '', room.label));
      button.addEventListener('click', () => handlers.onRoom?.(id));
      ui.roomTabs.append(button);
    }
  };

  const setRoom = (id) => {
    currentRoom = ROOMS[id] ? id : 'kitchen';
    const room = ROOMS[currentRoom];
    ui.roomBadge.textContent = `${room.emoji} ${room.label}`;
    for (const tab of ui.roomTabs.querySelectorAll('.room-tab')) {
      tab.classList.toggle('active', tab.dataset.room === currentRoom);
    }
  };

  const setLanguage = (name) => {
    ui.lang.textContent = name;
  };

  const setSources = (config) => {
    const providers = (config.providers || []).map((provider) => ({
      ...provider,
      enabled: provider.enabled || (provider.id === 'sketchfab' && localSketchfabEnabled),
    }));
    const on = providers.filter((p) => p.enabled).length;
    ui.sources.textContent = `${on}/${providers.length} free sources`;
    ui.sources.title = providers
      .map((p) => `${p.label} (${p.license})${p.enabled ? '' : ' — needs ' + p.needsKey}`)
      .join('\n');
  };

  const setConfig = (config) => {
    configSnapshot = config;
    staticMode = Boolean(config.static);
    ui.staticNote?.classList.toggle('hidden', !staticMode);
    ui.apiConnectionStatus.textContent = staticMode
      ? 'No API backend needed for Sketchfab. Configure ?api=https://<your-service>.onrender.com only for hosted voice transcription.'
      : 'API configuration loaded. Click Check connection to verify health.';
    ui.sketchfabToken.disabled = false;
    ui.sketchfabTokenForm.querySelector('button[type="submit"]').disabled = false;
    ui.sketchfabToken.placeholder = 'Paste Sketchfab API token';
    if (!localSketchfabEnabled) {
      const sketchfab = config.providers?.find((provider) => provider.id === 'sketchfab');
      const serverToken = !staticMode && (sketchfab?.tokenConfigured ?? sketchfab?.enabled);
      ui.sketchfabTokenStatus.textContent = serverToken
        ? 'Sketchfab downloads are enabled by the API server.'
        : 'Search works without a token; connect one to download Sketchfab models.';
    }
    ui.providerList.replaceChildren();
    for (const provider of config.providers || []) {
      const enabled = provider.enabled || (provider.id === 'sketchfab' && localSketchfabEnabled);
      const row = el('div', 'provider');
      row.dataset.provider = provider.id;
      row.dataset.serverEnabled = String(provider.enabled);
      const left = el('div');
      left.append(el('div', 'who', provider.label));
      left.append(el('div', 'what', `${provider.license} · ${provider.homepage}`));
      const right = el('div', `state${enabled ? '' : ' off'}`);
      if (enabled) {
        right.textContent = localSketchfabEnabled && provider.id === 'sketchfab'
          ? 'ready in this tab'
          : 'ready';
      } else if (provider.needsKey) {
        const link = el('a', '', `add ${provider.needsKey}`);
        link.href = provider.homepage;
        link.target = '_blank';
        link.rel = 'noreferrer';
        right.append(link);
      } else {
        right.textContent = 'fallback';
      }
      row.append(left, right);
      ui.providerList.append(row);
    }

    const voice = el('div', 'provider');
    const voiceLeft = el('div');
    voiceLeft.append(el('div', 'who', 'Voice input'));
    voiceLeft.append(el('div', 'what', config.asr?.mode === 'cloud'
      ? `cloud · ${config.asr.model}`
      : config.asr?.mode === 'local'
        ? `local Whisper · ${config.asr.model}`
        : 'browser speech engine'));
    const voiceRight = el('div', `state${config.asr?.mode === 'browser' ? ' off' : ''}`,
      config.asr?.mode === 'cloud' ? 'fast' : config.asr?.mode === 'local' ? 'local' : 'fallback');
    voice.append(voiceLeft, voiceRight);
    ui.providerList.append(voice);
  };

  const setSketchfabTokenState = (active, message) => {
    localSketchfabEnabled = Boolean(active);
    if (configSnapshot) {
      setConfig(configSnapshot);
      setSources(configSnapshot);
    }
    ui.sketchfabTokenStatus.textContent = message;
  };

  const showResults = (q, found, warnings = [], providers = null) => {
    results = Array.isArray(found) ? found : [];
    ui.results.classList.remove('hidden');
    ui.resultsTitle.textContent = `“${q}”`;
    ui.resultsSub.textContent = results.length
      ? `${results.length} free model${results.length === 1 ? '' : 's'} · pick one, then click a surface to place it`
      : 'No free models matched. Try a simpler noun like “chair” or “lamp”.';
    const sketchfab = providers.find((provider) => provider.id === 'sketchfab');
    const sketchfabWarning = warnings.find((warning) => warning.startsWith('Sketchfab:'));
    const sketchfabCount = results.filter((result) => result.provider === 'sketchfab').length;
    if (!providers) {
      ui.providerDebug.textContent = '';
    } else if (!providers.length) {
      ui.providerDebug.textContent = staticMode
        ? 'No provider status returned by the static backend.'
        : 'No provider status returned. Check that ?api points to the language-god-mode-api service.';
    } else if (!sketchfab?.enabled) {
      ui.providerDebug.textContent = 'Sketchfab is not connected. Set SKETCHFAB_TOKEN in Render or connect a token in Sources & setup.';
    } else if (sketchfabWarning) {
      ui.providerDebug.textContent = sketchfabWarning;
    } else if (sketchfabCount && sketchfab.tokenConfigured === false && !localSketchfabEnabled) {
      ui.providerDebug.textContent = `Sketchfab returned ${sketchfabCount} result${sketchfabCount === 1 ? '' : 's'}. Connect a token in Sources & setup to download them.`;
    } else if (sketchfabCount) {
      ui.providerDebug.textContent = `Sketchfab returned ${sketchfabCount} result${sketchfabCount === 1 ? '' : 's'}.`;
    } else {
      ui.providerDebug.textContent = 'Sketchfab is connected but returned no matching downloadable models.';
    }
    const otherWarnings = warnings.filter((warning) => !warning.startsWith('Sketchfab:'));
    if (otherWarnings.length) ui.resultsSub.textContent += ` · ${otherWarnings.join(' · ')}`;
    ui.grid.replaceChildren();
    ui.placeFirst.disabled = !results.length;

    if (!results.length) {
      ui.grid.append(el('div', 'empty', staticMode
        ? 'Nothing found. Try a simpler noun like “table”, “apple”, “lamp”, “chair” or “banana”.'
        : 'Nothing found. Try “table”, “apple”, “lamp”, “chair”, or add models to assets/library/.'));
      return;
    }

    for (const result of results) {
      const card = el('div', 'card');
      card.tabIndex = 0;
      card.setAttribute('role', 'button');
      card.setAttribute('aria-label', `Place ${result.name}`);

      const thumb = el('div', 'thumb');
      if (result.thumb) {
        const img = new Image();
        img.loading = 'lazy';
        img.alt = '';
        img.src = thumbUrl(result.thumb);
        img.addEventListener('error', () => {
          img.remove();
          thumb.append(el('div', 'initial', (result.name || '?').slice(0, 1)));
        });
        thumb.append(img);
      } else {
        thumb.append(el('div', 'initial', (result.name || '?').slice(0, 1)));
      }

      const page = el('a', 'card-page', '↗');
      page.href = result.page || '#';
      page.target = '_blank';
      page.rel = 'noreferrer';
      page.title = `Open ${result.providerLabel || result.provider} page`;
      page.addEventListener('click', (e) => e.stopPropagation());

      const name = el('div', 'card-name', result.name || 'Untitled');
      const meta = el('div', 'card-meta');
      meta.append(el('span', 'pill lic', result.license || 'free'));
      meta.append(el('span', 'pill', result.providerLabel || result.provider || ''));
      if (result.polycount) meta.append(el('span', 'pill', `${Math.round(result.polycount / 1000)}k tri`));

      card.append(thumb, name, meta, page);

      const pick = async () => {
        if (card.classList.contains('busy') || card.classList.contains('placed')) return;
        card.classList.add('busy');
        try {
          await handlers.onPick?.(result);
          card.classList.remove('busy');
          card.classList.add('placed');
          card.style.opacity = '0.55';
        } catch (err) {
          card.classList.remove('busy');
          toast(err.message || 'Could not place that model.', 'bad');
        }
      };

      card.addEventListener('click', pick);
      card.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          pick();
        }
      });
      ui.grid.append(card);
    }
  };

  const setInfo = (payload) => {
    if (!payload) {
      ui.info.classList.add('hidden');
      return;
    }
    const { vocab, query, asset } = payload;
    const english = query || asset?.name || 'object';
    const hindi = vocab?.word || '';
    ui.infoEn.textContent = english;
    ui.word.textContent = hindi || '—';
    ui.roman.textContent = vocab?.roman || '';
    ui.roman.classList.toggle('hidden', !vocab?.roman);
    ui.sentence.textContent = vocab?.sentence || '';
    ui.sentence.classList.toggle('hidden', !vocab?.sentence);
    ui.gloss.textContent = vocab?.gloss || '';
    ui.gloss.classList.toggle('hidden', !vocab?.gloss);
    ui.speakEnglish.disabled = !english;
    ui.speakWord.disabled = !hindi;
    ui.speakSentence.disabled = !vocab?.sentence;
    const bits = [asset?.providerLabel || asset?.provider, asset?.license, asset?.author]
      .filter(Boolean)
      .join(' · ');
    ui.credit.textContent = bits ? `${bits}${asset?.key ? ' · cached locally' : ''}` : '';
    ui.info.classList.remove('hidden');
    ui.info.dataset.word = hindi;
    ui.info.dataset.sentence = vocab?.sentence || '';
    ui.info.dataset.english = english;
  };

  const setSelection = (payload) => {
    if (!payload) {
      ui.transformBar.classList.add('hidden');
      return;
    }
    const name = payload.query || payload.asset?.name || 'object';
    ui.transformName.textContent = name;
    ui.transformBar.classList.remove('hidden');
  };

  ui.speakEnglish.addEventListener('click', () => {
    const english = ui.info.dataset.english;
    if (english) handlers.onSpeakEnglish?.(english);
  });

  ui.speakWord.addEventListener('click', () => {
    const word = ui.info.dataset.word;
    if (word) handlers.onSpeakWord?.(word);
  });

  ui.speakSentence.addEventListener('click', () => {
    const sentence = ui.info.dataset.sentence;
    if (sentence) handlers.onSpeakSentence?.(sentence);
  });

  ui.go.addEventListener('click', () => handlers.onSearch?.(ui.search.value));
  ui.search.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') handlers.onSearch?.(ui.search.value);
  });

  const startMic = (e) => {
    e?.preventDefault?.();
    handlers.onMicStart?.();
  };
  const stopMic = (e) => {
    e?.preventDefault?.();
    handlers.onMicEnd?.();
  };

  ui.mic.addEventListener('pointerdown', startMic);
  ui.mic.addEventListener('pointerup', stopMic);
  ui.mic.addEventListener('pointerleave', (e) => {
    if (ui.mic.classList.contains('live')) stopMic(e);
  });
  ui.mic.addEventListener('pointercancel', stopMic);

  ui.placeFirst.addEventListener('click', () => {
    if (results[0]) {
      const card = ui.grid.querySelector('.card');
      card?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    }
  });
  ui.closeResults.addEventListener('click', () => ui.results.classList.add('hidden'));

  document.querySelectorAll('[data-act]').forEach((button) => {
    button.addEventListener('click', () => handlers.onAction?.(button.dataset.act));
  });

  for (const button of ui.transformBar.querySelectorAll('[data-mode]')) {
    button.addEventListener('click', () => {
      for (const other of ui.transformBar.querySelectorAll('[data-mode]')) {
        other.classList.toggle('active', other === button);
      }
      handlers.onMode?.(button.dataset.mode);
    });
  }
  for (const button of ui.transformBar.querySelectorAll('[data-scale]')) {
    button.addEventListener('click', () => handlers.onScale?.(Number(button.dataset.scale)));
  }
  for (const button of ui.transformBar.querySelectorAll('[data-rotate]')) {
    button.addEventListener('click', () => handlers.onRotate?.(Number(button.dataset.rotate)));
  }
  for (const button of ui.transformBar.querySelectorAll('[data-delete]')) {
    button.addEventListener('click', () => handlers.onDelete?.());
  }

  ui.configBtn.addEventListener('click', () => ui.configDialog.showModal());
  ui.closeConfig.addEventListener('click', () => ui.configDialog.close());
  ui.configDialog.addEventListener('click', (e) => {
    if (e.target === ui.configDialog) ui.configDialog.close();
  });
  ui.checkApiConnection.addEventListener('click', async () => {
    ui.checkApiConnection.disabled = true;
    ui.apiConnectionStatus.textContent = 'Checking connection…';
    try {
      ui.apiConnectionStatus.textContent = await handlers.onCheckApi?.()
        || 'API connected successfully.';
    } catch (err) {
      ui.apiConnectionStatus.textContent = err.message || 'Could not connect to the API backend.';
    } finally {
      ui.checkApiConnection.disabled = false;
    }
  });
  ui.sketchfabTokenForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const token = ui.sketchfabToken.value.trim();
    if (!token) {
      ui.sketchfabTokenStatus.textContent = 'Paste a token first.';
      return;
    }
    const submit = ui.sketchfabTokenForm.querySelector('button[type="submit"]');
    submit.disabled = true;
    ui.sketchfabTokenStatus.textContent = 'Checking Sketchfab token…';
    try {
      const result = await handlers.onSketchfabToken?.(token);
      if (!result?.ok) {
        setSketchfabTokenState(false, result?.message || 'Could not use that token.');
        return;
      }
      ui.sketchfabToken.value = '';
      setSketchfabTokenState(true, result.message || 'Sketchfab connected successfully for this tab.');
    } catch (err) {
      ui.sketchfabTokenStatus.textContent = `Sketchfab connection failed: ${err.message}`;
    } finally {
      submit.disabled = staticMode;
    }
  });
  ui.clearSketchfabToken.addEventListener('click', () => {
    const result = handlers.onClearSketchfabToken?.();
    if (!result?.ok) {
      ui.sketchfabTokenStatus.textContent = result?.message || 'Could not clear the token.';
      return;
    }
    setSketchfabTokenState(false, result.message || 'Browser token cleared.');
  });

  buildRoomTabs();
  setRoom('kitchen');

  return {
    toast,
    setBusy,
    setListening,
    setVoiceSupported,
    setRoom,
    setLanguage,
    setSources,
    setConfig,
    setSketchfabTokenState,
    showResults,
    hideResults: () => ui.results.classList.add('hidden'),
    setInfo,
    setSelection,
    searchValue: () => ui.search.value.trim(),
    setSearchValue: (value) => { ui.search.value = value; },
    focusSearch: () => ui.search.focus(),
    isDialogOpen: () => ui.configDialog.open,
    setStatus: (text, tone) => handlers.onStatus?.(text, tone),
  };
}
