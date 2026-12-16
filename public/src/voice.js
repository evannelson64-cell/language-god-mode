// Voice in, voice out. Cloud transcription when configured; the browser's
// speech engine otherwise. Local Whisper is only used when the server is
// explicitly switched to local mode.

export class Voice {
  constructor(config) {
    this.mode = config?.asr?.mode || 'browser';
    this.busy = false;
    this.recorder = null;
    this.chunks = [];
    this.stream = null;
    this.recognition = null;
    this.browserResolve = null;
    this.stopped = false;
    this.transcribe = config?.transcribe || null;
    this.onBusyChange = config?.onBusyChange || (() => {});
  }

  get supported() {
    return Boolean(
      navigator.mediaDevices?.getUserMedia &&
      (this.mode === 'browser'
        ? (window.SpeechRecognition || window.webkitSpeechRecognition)
        : window.MediaRecorder),
    );
  }

  async start() {
    if (this.busy) return;
    this.busy = true;
    this.onBusyChange(true);
    this.stopped = false;

    if (this.mode === 'browser') {
      this.startBrowser();
      return;
    }
    try {
      await this.startMedia();
    } catch (error) {
      this.busy = false;
      this.onBusyChange(false);
      this.stream?.getTracks().forEach((track) => track.stop());
      this.stream = null;
      this.recorder = null;
      throw error;
    }
  }

  startBrowser() {
    const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Recognition) {
      this.busy = false;
      this.onBusyChange(false);
      throw new Error('This browser has no speech recognition. Add a cloud ASR key or type your command.');
    }
    const recognition = new Recognition();
    recognition.lang = new URLSearchParams(location.search).get('asr') || 'en-US';
    recognition.interimResults = false;
    recognition.continuous = false;
    recognition.maxAlternatives = 1;
    this.recognition = recognition;
    this.browserText = '';
    this.browserError = null;

    recognition.onresult = (event) => {
      this.browserText = event.results?.[0]?.[0]?.transcript || '';
    };
    recognition.onerror = (event) => {
      this.browserError = event.error === 'not-allowed'
        ? 'Microphone permission was denied.'
        : `Speech recognition error: ${event.error}`;
    };
    recognition.onend = () => {
      this.busy = false;
      this.onBusyChange(false);
      this.recognition = null;
      const resolve = this.browserResolve;
      this.browserResolve = null;
      if (resolve) {
        if (this.browserError) resolve({ error: this.browserError });
        else resolve({ text: this.browserText.trim() });
      }
    };

    try {
      recognition.start();
    } catch (err) {
      this.busy = false;
      this.onBusyChange(false);
      this.recognition = null;
      throw err;
    }
  }

  async startMedia() {
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 },
      });
    } catch (err) {
      this.busy = false;
      this.onBusyChange(false);
      throw new Error('Microphone permission was denied. Allow it in the browser and try again.');
    }
    const preferred = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'];
    const mimeType = preferred.find((type) => MediaRecorder.isTypeSupported(type)) || '';
    this.chunks = [];
    this.recorder = new MediaRecorder(this.stream, mimeType ? { mimeType, audioBitsPerSecond: 64000 } : {});
    this.recorder.ondataavailable = (event) => {
      if (event.data?.size) this.chunks.push(event.data);
    };
    this.recorder.start(100);
  }

  async stop() {
    if (!this.busy) return '';

    if (this.mode === 'browser') {
      if (!this.recognition) return '';
      return new Promise((resolve, reject) => {
        this.browserResolve = (value) => {
          if (value?.error) reject(new Error(value.error));
          else resolve(value?.text || '');
        };
        try {
          this.recognition.stop();
        } catch {
          resolve('');
        }
      });
    }

    const recorder = this.recorder;
    if (!recorder || recorder.state === 'inactive') {
      this.busy = false;
      this.onBusyChange(false);
      return '';
    }

    const blob = await new Promise((resolve) => {
      recorder.onstop = () => resolve(new Blob(this.chunks, { type: recorder.mimeType || 'audio/webm' }));
      try {
        recorder.stop();
      } catch {
        resolve(new Blob(this.chunks, { type: recorder.mimeType || 'audio/webm' }));
      }
    });

    this.stream?.getTracks().forEach((track) => track.stop());
    this.stream = null;
    this.recorder = null;
    this.busy = false;
    this.onBusyChange(false);

    if (blob.size < 800) return '';
    const ext = blob.type.includes('mp4') ? 'mp4' : 'webm';
    const started = performance.now();
    try {
      if (!this.transcribe) throw new Error('Speech transcription needs a configured HTTPS backend.');
      const data = await this.transcribe(blob, ext);
      this.lastLatency = Math.round(performance.now() - started);
      return String(data.text || '').trim();
    } catch (err) {
      throw err;
    }
  }

  cancel() {
    try { this.recognition?.abort?.(); } catch { /* ignore */ }
    try { this.recorder?.stop?.(); } catch { /* ignore */ }
    this.stream?.getTracks().forEach((track) => track.stop());
    this.stream = null;
    this.recorder = null;
    this.recognition = null;
    this.busy = false;
    this.onBusyChange(false);
  }

  speak(text, lang = 'hi-IN') {
    if (!text || !window.speechSynthesis) return;
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = lang;
    utterance.rate = 0.9;
    const voices = speechSynthesis.getVoices();
    const voice = voices.find((v) => v.lang?.toLowerCase().startsWith(lang.slice(0, 2)));
    if (voice) utterance.voice = voice;
    speechSynthesis.cancel();
    speechSynthesis.speak(utterance);
  }
}
