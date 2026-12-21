'use strict';
// 烏茲別克語語音：Ovoz TTS 模型在手機上直接合成（檔案放在 vendor/voice/，來源見 NOTICE）。
// 使用者按下載後存進 Cache Storage，之後離線可用。

const VOICE_CACHE = 'voice-v1'; // 與 sw.js 一致
const VOICE_DIR = 'vendor/voice/';
const VOICE_FILES = [ // [檔名, 位元組數]
  ['ovoz-tts-v1.onnx', 21355811],
  ['ort-wasm-simd-threaded.wasm', 11905541],
  ['ort.wasm.min.js', 49926],
  ['ort-wasm-simd-threaded.mjs', 20321],
  ['uz-frontend.mjs', 17039],
];
const VOICE_MB = Math.round(VOICE_FILES.reduce((n, [, size]) => n + size, 0) / 1e6);

let voiceReady = false;
let voiceEngine = null; // Promise<{session, frontend}>
let voiceDownloading = false;
const voiceAudio = new Map();

const voiceUrl = (name) => new URL(VOICE_DIR + name, location.href).href;

function renderVoice(message) {
  $('voiceDownload').hidden = voiceReady;
  $('voiceRemove').hidden = !voiceReady;
  $('voiceDownload').disabled = voiceDownloading;
  $('voiceGet').disabled = voiceDownloading;
  $('voiceState').textContent = message ??
    (voiceReady ? '已下載，可離線朗讀。' : `尚未下載（約 ${VOICE_MB} MB，建議用 Wi-Fi）。`);
  if (voiceReady) $('voiceGet').hidden = true;
}

async function checkVoice() {
  if ('caches' in window) {
    const cache = await caches.open(VOICE_CACHE);
    const hits = await Promise.all(VOICE_FILES.map(([name]) => cache.match(voiceUrl(name))));
    voiceReady = hits.every(Boolean);
  }
  renderVoice();
}

async function downloadVoice() {
  if (voiceDownloading) return;
  if (!('caches' in window)) return renderVoice('這個瀏覽器無法儲存語音檔。');
  voiceDownloading = true;
  const total = VOICE_FILES.reduce((n, [, size]) => n + size, 0);
  let done = 0;
  const progress = (text) => { renderVoice(text); setStatus(text); };
  try {
    const cache = await caches.open(VOICE_CACHE);
    for (const [name, size] of VOICE_FILES) {
      if (!(await cache.match(voiceUrl(name)))) {
        progress(`下載烏茲別克語音中… ${Math.round(done / total * 100)}%`);
        const res = await fetch(voiceUrl(name), { cache: 'no-cache' });
        if (!res.ok) throw new Error(String(res.status));
        // 有些伺服器把 .mjs 標成純文字，瀏覽器會拒絕執行，存檔時自行標正確類型
        const headers = new Headers(res.headers);
        if (name.endsWith('js')) headers.set('Content-Type', 'text/javascript');
        await cache.put(voiceUrl(name), new Response(await res.blob(), { headers }));
      }
      done += size;
    }
    voiceReady = true;
    progress('烏茲別克語音已下載，可離線朗讀。請再按一次朗讀。');
  } catch {
    progress('語音下載失敗，請確認網路和手機剩餘空間後再試。');
  } finally {
    voiceDownloading = false;
    renderVoice(voiceReady ? undefined : $('voiceState').textContent);
  }
}

async function removeVoice() {
  await caches.delete(VOICE_CACHE);
  voiceReady = false;
  voiceEngine = null;
  voiceAudio.clear();
  renderVoice();
}

function loadEngine() {
  voiceEngine ??= (async () => {
    if (!window.ort) {
      await new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = voiceUrl('ort.wasm.min.js');
        script.onload = resolve;
        script.onerror = reject;
        document.head.append(script);
      });
    }
    ort.env.wasm.wasmPaths = new URL(VOICE_DIR, location.href).href;
    ort.env.wasm.numThreads = 1;
    const frontend = await import(voiceUrl('uz-frontend.mjs'));
    const model = await (await fetch(voiceUrl('ovoz-tts-v1.onnx'))).arrayBuffer();
    const session = await ort.InferenceSession.create(new Uint8Array(model), { executionProviders: ['wasm'] });
    return { session, frontend };
  })().catch((e) => { voiceEngine = null; throw e; });
  return voiceEngine;
}

async function synthSentence({ session, frontend }, sentence, speed) {
  const { ids, stress } = frontend.phonemize(sentence);
  if (ids.length > frontend.MAX_TOKENS) {
    const words = sentence.split(/\s+/);
    if (words.length > 1) {
      const mid = Math.ceil(words.length / 2);
      return [
        ...await synthSentence({ session, frontend }, words.slice(0, mid).join(' '), speed),
        ...await synthSentence({ session, frontend }, words.slice(mid).join(' '), speed),
      ];
    }
  }
  const ints = (v) => new ort.Tensor('int64', BigInt64Array.from(v, BigInt), [1, v.length]);
  const float = (v) => new ort.Tensor('float32', Float32Array.of(v), [1]);
  const out = await session.run({
    tokens: ints(ids), stress: ints(stress),
    voice: new ort.Tensor('int64', BigInt64Array.of(0n), [1]),
    speed: float(speed), pitch_shift: float(0), pitch_range: float(1),
  });
  return [out.audio.data];
}

function toWav(parts, rate = 24000) {
  const pause = Math.round(rate * 0.15);
  const length = parts.reduce((n, p) => n + p.length + pause, 0);
  const view = new DataView(new ArrayBuffer(44 + length * 2));
  const str = (o, s) => [...s].forEach((c, i) => view.setUint8(o + i, c.charCodeAt(0)));
  str(0, 'RIFF'); view.setUint32(4, 36 + length * 2, true); str(8, 'WAVEfmt ');
  view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
  view.setUint32(24, rate, true); view.setUint32(28, rate * 2, true);
  view.setUint16(32, 2, true); view.setUint16(34, 16, true);
  str(36, 'data'); view.setUint32(40, length * 2, true);
  let offset = 44;
  for (const part of parts) {
    for (const sample of part) {
      view.setInt16(offset, Math.max(-1, Math.min(1, sample)) * 32767, true);
      offset += 2;
    }
    offset += pause * 2;
  }
  return new Blob([view], { type: 'audio/wav' });
}

async function synthesizeUzbek(text, slowly) {
  const engine = await loadEngine();
  const parts = [];
  for (const sentence of engine.frontend.splitSentences(text)) {
    parts.push(...await synthSentence(engine, sentence, slowly ? 0.75 : 1));
  }
  return toWav(parts);
}

// 必須在按鈕事件中直接呼叫，iOS 才允許播放
async function speakWithVoice(text) {
  player.src = SILENCE;
  player.play().catch(() => {});
  const key = `${slow}|${text}`;
  let url = voiceAudio.get(key);
  if (!url) {
    setStatus('產生語音中…');
    url = URL.createObjectURL(await synthesizeUzbek(text, slow));
    voiceAudio.set(key, url);
  }
  setStatus('');
  player.src = url;
  await player.play();
}

$('voiceDownload').onclick = downloadVoice;
$('voiceGet').onclick = downloadVoice;
$('voiceRemove').onclick = () => { if (confirm('刪除已下載的烏茲別克語音？')) removeVoice(); };
checkVoice();
