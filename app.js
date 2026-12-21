'use strict';

const LANGS = {
  zh: { label: '中文', mm: 'zh-TW', speech: 'zh-TW' },
  ru: { label: '俄文', mm: 'ru', speech: 'ru-RU' },
  en: { label: '英文', mm: 'en', speech: 'en-US' },
  uz: { label: '烏茲別克文', mm: 'uz', speech: 'uz-UZ' },
};
const MAX_BYTES = 500; // MyMemory 每次查詢上限

const $ = (id) => document.getElementById(id);
const store = {
  get(k, fallback) {
    try { return JSON.parse(localStorage.getItem(k)) ?? fallback; } catch { return fallback; }
  },
  set(k, v) {
    try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* 私密瀏覽或空間已滿 */ }
  },
};

let src = store.get('src', 'zh');
let tgt = store.get('tgt', 'uz');
let slow = store.get('slow', false);
localStorage.removeItem('cache');
let cache = store.get('cache2', {});
let requestId = 0;
let timer = null;

/* ---------- 翻譯 ---------- */

const bytes = (s) => new TextEncoder().encode(s).length;

// 依標點切段，每段不超過服務上限
function chunk(line) {
  const parts = line.match(/[^。！？；，.!?;,]+[。！？；，.!?;,]*\s*|[。！？；，.!?;,]+\s*/g) || [];
  const out = [];
  let cur = '';
  for (const part of parts) {
    if (bytes(cur + part) <= MAX_BYTES) { cur += part; continue; }
    if (cur) out.push(cur);
    cur = '';
    for (const ch of part) {
      if (bytes(cur + ch) > MAX_BYTES) { out.push(cur); cur = ''; }
      cur += ch;
    }
  }
  if (cur) out.push(cur);
  return out;
}

const decoder = document.createElement('textarea');
function decodeEntities(s) {
  decoder.innerHTML = s;
  return decoder.value;
}

// 主要用 Google（非正式開放的網址，可能被擋），失敗時改用 MyMemory
let googleRetryAt = 0;
let backupUsed = 0; // 備援翻譯的使用次數

async function googleChunk(text, from, to) {
  const url = 'https://translate.googleapis.com/translate_a/single?' +
    new URLSearchParams({ client: 'gtx', sl: LANGS[from].mm, tl: LANGS[to].mm, dt: 't', q: text });
  const abort = new AbortController();
  const timeout = setTimeout(() => abort.abort(), 6000);
  try {
    const res = await fetch(url, { signal: abort.signal });
    if (!res.ok) throw new Error('google');
    const data = await res.json();
    const result = data[0].map((part) => part[0]).join('');
    if (!result) throw new Error('google');
    return result;
  } finally {
    clearTimeout(timeout);
  }
}

async function myMemoryChunk(text, from, to) {
  const url = 'https://api.mymemory.translated.net/get?' +
    new URLSearchParams({ q: text, langpair: `${LANGS[from].mm}|${LANGS[to].mm}` });
  const res = await fetch(url);
  if (res.status === 429) throw new Error('quota');
  const data = await res.json();
  if (data.quotaFinished || Number(data.responseStatus) === 429) throw new Error('quota');
  if (Number(data.responseStatus) !== 200) throw new Error('service');
  // 資料庫裡混有帶網頁標籤的錯誤資料，挑第一筆乾淨的
  const candidates = [data.responseData.translatedText, ...(data.matches || []).map((m) => m.translation)];
  const clean = candidates
    .map((c) => decodeEntities(String(c ?? '')).trim())
    .find((c) => c && !/<\/?[a-z][^>]*>/i.test(c));
  if (!clean) throw new Error('service');
  return clean;
}

async function translateChunk(text, from, to) {
  if (Date.now() >= googleRetryAt) {
    try {
      return await googleChunk(text, from, to);
    } catch {
      if (navigator.onLine) googleRetryAt = Date.now() + 60000;
    }
  }
  const result = await myMemoryChunk(text, from, to);
  backupUsed++;
  return result;
}

async function translateText(text, from, to) {
  const basic = findBasic(text, from, to);
  if (basic) return basic;
  const lines = [];
  for (const line of text.split('\n')) {
    if (!line.trim()) { lines.push(''); continue; }
    const done = [];
    for (const piece of chunk(line)) done.push(await translateChunk(piece.trim(), from, to));
    lines.push(done.join(to === 'zh' ? '' : ' '));
  }
  return lines.join('\n');
}

async function translate() {
  clearTimeout(timer);
  const id = ++requestId;
  const text = $('input').value.trim();
  if (!text) return show('', '');
  if (src === tgt) return show(text, '原文和譯文是同一種語言');

  const key = `${src}|${tgt}|${text}`;
  if (cache[key]) return show(cache[key], '');

  show('', '翻譯中…');
  try {
    const before = backupUsed;
    const result = await translateText(text, src, tgt);
    // 備援譯文不存快取，下次仍先試 Google
    if (backupUsed !== before) {
      if (id === requestId) show(result, '這是備用翻譯，請留意是否正確。');
      return;
    }
    cache[key] = result;
    const keys = Object.keys(cache);
    if (keys.length > 200) delete cache[keys[0]];
    store.set('cache2', cache);
    if (id === requestId) show(result, '');
  } catch (e) {
    if (id !== requestId) return;
    const msg = e.message === 'quota' ? '今天的免費翻譯額度用完了，請明天再試。'
      : !navigator.onLine ? '目前沒有網路。'
      : '翻譯失敗，請按「翻譯」再試一次。';
    show('', msg);
  }
}

function show(text, status) {
  $('output').textContent = text;
  $('output').lang = LANGS[tgt].speech;
  $('status').textContent = status;
}

/* ---------- 朗讀 ---------- */

// iOS 17+：讓朗讀視為媒體播放，不受靜音鍵影響（不支援的瀏覽器會忽略）
try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) {}

const synth = window.speechSynthesis;
let voices = [];
const loadVoices = () => { voices = synth ? synth.getVoices() : []; };
loadVoices();
if (synth) synth.onvoiceschanged = loadVoices;

function findVoice(tag) {
  const norm = (s) => s.replace('_', '-').toLowerCase();
  const want = tag.toLowerCase();
  return voices.find((v) => norm(v.lang) === want) ||
    voices.find((v) => norm(v.lang).split('-')[0] === want.split('-')[0]);
}

// 把烏茲別克拉丁字母改寫成土耳其語拼法，讓土耳其語聲音讀得接近
function uzToTurkish(text) {
  return text
    .replace(/o['’‘ʻʼ`]/g, 'o').replace(/O['’‘ʻʼ`]/g, 'O')
    .replace(/g['’‘ʻʼ`]/g, 'ğ').replace(/G['’‘ʻʼ`]/g, 'Ğ')
    .replace(/sh/g, 'ş').replace(/S[hH]/g, 'Ş')
    .replace(/ch/g, 'ç').replace(/C[hH]/g, 'Ç')
    .replace(/j/g, 'c').replace(/J/g, 'C')
    .replace(/x/g, 'h').replace(/X/g, 'H')
    .replace(/q/g, 'k').replace(/Q/g, 'K');
}

function speakWithDevice(text, tag) {
  if (!synth) return setStatus('這個瀏覽器不支援朗讀。');
  loadVoices();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = tag;
  const voice = findVoice(tag);
  if (voice) u.voice = voice;
  u.rate = slow ? 0.6 : 0.95;
  u.volume = 1;
  let started = false;
  u.onstart = () => { started = true; setStatus(''); };
  u.onerror = (e) => {
    if (e.error !== 'interrupted' && e.error !== 'canceled') setStatus('朗讀失敗，請再按一次。');
  };
  synth.cancel();
  // 部分手機瀏覽器（特別是已加到桌面的版本）cancel 後立刻 speak 會被吞掉
  setTimeout(() => {
    synth.resume();
    synth.speak(u);
    setTimeout(() => {
      if (!started) setStatus(voice
        ? '沒有聲音？請確認手機未開靜音（iPhone 側邊靜音鍵）、媒體音量已調高。'
        : '這支手機沒有安裝此語言的語音，請到手機設定新增文字轉語音語言。');
    }, 2500);
  }, 80);
}

const player = new Audio();
const audioCache = new Map();
// 0.05 秒靜音，用來在按鈕事件當下解鎖 iOS 播放
const SILENCE = (() => {
  const n = 400;
  const buf = new DataView(new ArrayBuffer(44 + n));
  const str = (o, s) => [...s].forEach((c, i) => buf.setUint8(o + i, c.charCodeAt(0)));
  str(0, 'RIFF'); buf.setUint32(4, 36 + n, true); str(8, 'WAVEfmt ');
  buf.setUint32(16, 16, true); buf.setUint16(20, 1, true); buf.setUint16(22, 1, true);
  buf.setUint32(24, 8000, true); buf.setUint32(28, 8000, true);
  buf.setUint16(32, 1, true); buf.setUint16(34, 8, true);
  str(36, 'data'); buf.setUint32(40, n, true);
  for (let i = 0; i < n; i++) buf.setUint8(44 + i, 128);
  return URL.createObjectURL(new Blob([buf], { type: 'audio/wav' }));
})();

const escapeXml = (s) => s.replace(/[<>&'"]/g, (c) => `&#${c.charCodeAt(0)};`);

async function speakWithAzure(text, key, region) {
  player.src = SILENCE;
  player.play().catch(() => {});
  const cacheKey = `${slow}|${text}`;
  let url = audioCache.get(cacheKey);
  if (!url) {
    setStatus('產生語音中…');
    const ssml = `<speak version="1.0" xml:lang="uz-UZ"><voice name="uz-UZ-MadinaNeural">` +
      `<prosody rate="${slow ? '-30%' : '0%'}">${escapeXml(text)}</prosody></voice></speak>`;
    const res = await fetch(`https://${region}.tts.speech.microsoft.com/cognitiveservices/v1`, {
      method: 'POST',
      headers: {
        'Ocp-Apim-Subscription-Key': key,
        'Content-Type': 'application/ssml+xml',
        'X-Microsoft-OutputFormat': 'audio-24khz-48kbitrate-mono-mp3',
      },
      body: ssml,
    });
    if (!res.ok) throw new Error(String(res.status));
    url = URL.createObjectURL(await res.blob());
    audioCache.set(cacheKey, url);
  }
  setStatus('');
  player.src = url;
  await player.play();
}

function speak(text, lang) {
  if (!text) return;
  if (synth) synth.cancel();
  player.pause();
  if (lang !== 'uz') return speakWithDevice(text, LANGS[lang].speech);

  const key = store.get('azKey', '');
  const region = store.get('azRegion', '');
  if (key && region && navigator.onLine) {
    speakWithAzure(text, key, region).catch(() => setStatus('Azure 語音失敗，請檢查金鑰、區域和網路。'));
    return;
  }
  if (voiceReady) {
    speakWithVoice(text).catch(() => {
      speakApprox(text);
      setStatus('烏茲別克語音無法啟動，改用近似發音。');
    });
    return;
  }
  loadVoices();
  if (findVoice('uz-UZ')) return speakWithDevice(text, 'uz-UZ');
  speakApprox(text);
  offerVoice();
}

function speakApprox(text) {
  setStatus('近似發音（用土耳其語聲音）');
  speakWithDevice(uzToTurkish(text), 'tr-TR');
}

// 尚未下載真正的烏茲別克語音時，顯示下載按鈕（不自動下載，避免用掉行動流量）
function offerVoice() {
  const button = $('voiceGet');
  const view = $('phraseView').hidden ? 'status' : 'phraseStatus';
  $(view).after(button);
  button.textContent = `下載真正的烏茲別克語音（約 ${VOICE_MB} MB）`;
  button.hidden = false;
}

const setStatus = (s) => { $($('phraseView').hidden ? 'status' : 'phraseStatus').textContent = s; };

/* ---------- 介面 ---------- */

// 只在文字系統明確時自動切換原文語言
function guessSource(text) {
  if (/\p{Script=Han}/u.test(text)) return 'zh';
  if (/[ўқғҳЎҚҒҲ]/.test(text)) return 'uz';
  if (/\p{Script=Cyrillic}/u.test(text)) return 'ru';
  if (/[a-z]/i.test(text)) return src === 'zh' || src === 'ru' ? 'en' : src;
  return src;
}

function renderLangs() {
  for (const [boxId, current] of [['srcLangs', src], ['tgtLangs', tgt]]) {
    for (const b of $(boxId).children) b.setAttribute('aria-pressed', b.dataset.lang === current);
  }
  $('input').lang = LANGS[src].speech;
  store.set('src', src);
  store.set('tgt', tgt);
}

function buildLangs(boxId, onPick) {
  for (const [code, { label }] of Object.entries(LANGS)) {
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.lang = code;
    b.textContent = label;
    b.onclick = () => { onPick(code); renderLangs(); translate(); };
    $(boxId).append(b);
  }
}

buildLangs('srcLangs', (code) => { src = code; });
buildLangs('tgtLangs', (code) => { tgt = code; });
renderLangs();

$('input').addEventListener('input', () => {
  clearTimeout(timer);
  requestId++; // 讓舊的翻譯結果失效
  const text = $('input').value;
  if (!text.trim()) return show('', '');
  const guess = guessSource(text);
  if (guess !== src) {
    if (guess === tgt) tgt = src; // 避免原文和譯文變成同一種語言
    src = guess;
  }
  renderLangs();
  show('', '');
  timer = setTimeout(translate, 1200);
});

$('go').onclick = translate;
$('clear').onclick = () => { $('input').value = ''; translate(); $('input').focus(); };
$('swap').onclick = () => {
  const result = $('output').textContent;
  [src, tgt] = [tgt, src];
  if (result) $('input').value = result;
  renderLangs();
  translate();
};
$('speakSrc').onclick = () => speak($('input').value.trim(), src);
$('speakTgt').onclick = () => speak($('output').textContent, tgt);
$('slow').setAttribute('aria-pressed', slow);
$('slow').onclick = () => {
  slow = !slow;
  store.set('slow', slow);
  $('slow').setAttribute('aria-pressed', slow);
};
$('copy').onclick = async () => {
  const text = $('output').textContent;
  if (!text) return;
  try {
    await navigator.clipboard.writeText(text);
    setStatus('已複製');
  } catch {
    setStatus('無法複製，請長按譯文選取。');
  }
};
$('big').onclick = () => {
  const text = $('output').textContent;
  if (!text) return;
  $('bigText').textContent = text;
  $('bigView').hidden = false;
};
$('bigClose').onclick = () => { $('bigView').hidden = true; };

$('settingsBtn').onclick = () => {
  $('azKey').value = store.get('azKey', '');
  $('azRegion').value = store.get('azRegion', '');
  $('settings').returnValue = '';
  $('settings').showModal();
};
$('settings').addEventListener('close', () => {
  if ($('settings').returnValue !== 'save') return;
  store.set('azKey', $('azKey').value.trim());
  store.set('azRegion', $('azRegion').value.trim().toLowerCase().replace(/[^a-z0-9]/g, ''));
  audioCache.clear();
});

const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent);
const isStandalone = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
$('installHint').hidden = !isIOS || isStandalone || store.get('hintHidden', false);
$('hideHint').onclick = () => { $('installHint').hidden = true; store.set('hintHidden', true); };

const showNet = () => {
  $('net').textContent = navigator.onLine ? '' : '● 離線';
};
addEventListener('online', showNet);
addEventListener('offline', showNet);
showNet();

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
