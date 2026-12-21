'use strict';
// 常用句：依場景標籤分類，四種語言的譯文存在手機裡，離線也能看和朗讀。
// 與 app.js 共用 LANGS、store、translateText、speak 等。

const DEFAULT_TAGS = ['交通', '用餐', '購物', '住宿', '緊急'];
const NO_TAG = '未分類';

let tags = store.get('tags', DEFAULT_TAGS);
let phrases = store.get('phrases', []);
let filter = null; // null = 全部
let editing = null; // 編輯中的句子；null = 新增
let source = store.get('phraseSource', phrases.length ? 'mine' : 'builtin');

function savePhrases() {
  try {
    localStorage.setItem('phrases', JSON.stringify(phrases));
    localStorage.setItem('tags', JSON.stringify(tags));
  } catch {
    alert('儲存失敗：手機空間不足，或正在使用私密瀏覽。');
  }
}

const el = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
};

// 補齊缺少的語言；沒網路時保留已有的，下次再補
async function fillTranslations(phrase) {
  for (const code of Object.keys(LANGS)) {
    if (phrase.texts[code]) continue;
    const from = phrase.src;
    const source = phrase.texts[from];
    try {
      const result = await translateText(source, from, code);
      if (phrase.texts[from] !== source) return; // 期間被修改過
      phrase.texts[code] = result;
      savePhrases();
      renderPhrases();
    } catch {
      return;
    }
  }
}

function addPhrase(from, text, tag, known = {}) {
  let phrase = phrases.find((p) => p.src === from && p.texts[from] === text);
  if (phrase) {
    phrase.tag = tag;
  } else {
    phrase = { id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, src: from, tag, texts: { ...known, [from]: text } };
    phrases.unshift(phrase);
  }
  savePhrases();
  renderPhrases();
  fillTranslations(phrase);
}

/* ---------- 列表 ---------- */

function renderPhrases() {
  for (const b of $('phraseLangs').children) b.setAttribute('aria-pressed', b.dataset.lang === tgt);
  const mineView = source === 'mine';
  $('srcMine').setAttribute('aria-pressed', mineView);
  $('srcBuiltin').setAttribute('aria-pressed', !mineView);

  const list = mineView ? phrases : builtinPhrases;
  const names = mineView ? tags : [...new Set(builtinPhrases.map((p) => p.tag))];
  const tagOf = (p) => (names.includes(p.tag) ? p.tag : NO_TAG);
  const chips = [null, ...names];
  if (list.some((p) => tagOf(p) === NO_TAG)) chips.push(NO_TAG);
  if (!chips.includes(filter)) filter = null;
  $('tagChips').replaceChildren(...chips.map((value) => {
    const b = el('button', { type: 'button', textContent: value ?? '全部', onclick: () => { filter = value; renderPhrases(); } });
    b.setAttribute('aria-pressed', filter === value);
    return b;
  }));

  const query = basicKey($('search').value);
  const shown = list.filter((p) =>
    (filter === null || tagOf(p) === filter) &&
    (!query || basicKey(Object.values(p.texts).join('') + tagOf(p)).includes(query)));

  if (!shown.length) {
    const empty = mineView && !list.length
      ? '還沒有句子。按「＋ 新增句子」，或到「內建旅行句」按「收藏」。'
      : '找不到符合的句子。';
    $('phraseList').replaceChildren(el('p', { className: 'empty', textContent: empty }));
    return;
  }

  $('phraseList').replaceChildren(...shown.map((p) => {
    const mine = p.texts.zh || p.texts[p.src];
    const theirs = p.texts[tgt];
    const say = el('button', { type: 'button', className: 'say', onclick: () => {
      if (p.texts[tgt]) speak(p.texts[tgt], tgt);
      else fillTranslations(p);
    } },
      el('span', { className: 'mine', textContent: mine }),
      el('span', { className: 'theirs', textContent: theirs || '尚未翻譯（有網路時點一下補翻）' }));
    const last = p.builtin
      ? el('button', { type: 'button', textContent: '☆ 收藏', onclick: () => keep(p) })
      : el('button', { type: 'button', textContent: '編輯', onclick: () => openEditor(p) });
    return el('div', { className: 'card phrase' }, say,
      el('div', { className: 'actions' },
        el('span', { className: 'tag', textContent: tagOf(p) }),
        el('button', { type: 'button', textContent: '放大', onclick: () => {
          if (!p.texts[tgt]) return;
          $('bigText').textContent = p.texts[tgt];
          $('bigView').hidden = false;
        } }),
        last));
  }));
}

// 把內建句複製到「我的句子」，之後可改譯文、換標籤
function keep(p) {
  if (!tags.includes(p.tag)) tags.push(p.tag);
  addPhrase('zh', p.texts.zh, p.tag, p.texts);
  $('phraseStatus').textContent = '已收藏到「我的句子」。';
}

function setSource(value) {
  source = value;
  filter = null;
  store.set('phraseSource', value);
  $('phraseStatus').textContent = '';
  renderPhrases();
}

/* ---------- 新增／編輯 ---------- */

function fillTagSelect(selected) {
  $('phraseTag').replaceChildren(...[...tags, NO_TAG].map((t) => el('option', { value: t, textContent: t })));
  $('phraseTag').value = tags.includes(selected) ? selected : NO_TAG;
}

function openEditor(phrase) {
  editing = phrase;
  $('editorTitle').textContent = phrase ? '編輯句子' : '新增句子';
  fillTagSelect(phrase ? phrase.tag : tags.includes(filter) ? filter : tags[0]);
  $('newTag').value = '';
  $('newText').value = '';
  $('newBox').hidden = !!phrase;
  $('editBox').hidden = !phrase;
  $('deletePhrase').hidden = !phrase;
  if (phrase) {
    for (const code of Object.keys(LANGS)) $(`edit-${code}`).value = phrase.texts[code] || '';
  }
  $('editor').showModal();
}

function pickedTag() {
  const name = $('newTag').value.trim();
  if (!name || name === NO_TAG) return $('phraseTag').value;
  if (!tags.includes(name)) tags.push(name);
  return name;
}

$('editorForm').onsubmit = () => {
  if (!editing) source = 'mine';
  if (!editing) {
    const text = $('newText').value.trim();
    if (!text) return;
    // $('saveCurrent') 帶進來的譯文一併存下，省一次翻譯
    const known = draft && draft.text === text ? draft.known : {};
    addPhrase(draft && draft.text === text ? draft.src : guessSource(text), text, pickedTag(), known);
  } else {
    const texts = {};
    for (const code of Object.keys(LANGS)) {
      const value = $(`edit-${code}`).value.trim();
      if (value) texts[code] = value;
    }
    if (!Object.keys(texts).length) return;
    // 改了原文而其他語言沒動，就重新翻譯
    const from = texts[editing.src] ? editing.src : Object.keys(texts)[0];
    if (texts[from] !== editing.texts[from]) {
      for (const code of Object.keys(texts)) {
        if (code !== from && texts[code] === editing.texts[code]) delete texts[code];
      }
    }
    Object.assign(editing, { src: from, texts, tag: pickedTag() });
    savePhrases();
    renderPhrases();
    fillTranslations(editing);
  }
};

let draft = null; // 從翻譯頁帶入的句子

$('addPhrase').onclick = () => { draft = null; openEditor(null); };
$('saveCurrent').onclick = () => {
  const text = $('input').value.trim();
  if (!text) return setStatus('請先輸入句子。');
  const result = $('output').textContent;
  draft = { src, text, known: result && src !== tgt ? { [tgt]: result } : {} };
  openEditor(null);
  $('newText').value = text;
};
$('editorCancel').onclick = () => $('editor').close();
$('deletePhrase').onclick = () => {
  if (!confirm('刪除這個句子？')) return;
  phrases = phrases.filter((p) => p !== editing);
  savePhrases();
  renderPhrases();
  $('editor').close();
};

/* ---------- 標籤管理 ---------- */

function renderTagRows() {
  $('tagRows').replaceChildren(...tags.map((name) => el('div', { className: 'row' },
    el('span', { textContent: name }),
    el('button', { type: 'button', textContent: '改名', onclick: () => renameTag(name) }),
    el('button', { type: 'button', textContent: '刪除', onclick: () => removeTag(name) }))));
}

function afterTagChange() {
  savePhrases();
  renderTagRows();
  renderPhrases();
}

function renameTag(old) {
  const name = (prompt('新的標籤名稱', old) || '').trim();
  if (!name || name === old || name === NO_TAG) return;
  tags = [...new Set(tags.map((t) => (t === old ? name : t)))];
  for (const p of phrases) if (p.tag === old) p.tag = name;
  if (filter === old) filter = name;
  afterTagChange();
}

function removeTag(name) {
  if (!confirm(`刪除標籤「${name}」？裡面的句子會保留，改為「${NO_TAG}」。`)) return;
  tags = tags.filter((t) => t !== name);
  for (const p of phrases) if (p.tag === name) p.tag = NO_TAG;
  afterTagChange();
}

$('manageTags').onclick = () => { renderTagRows(); $('backupText').value = ''; $('backupStatus').textContent = ''; $('tagDialog').showModal(); };
$('addTag').onclick = () => {
  const name = $('tagName').value.trim();
  if (!name || name === NO_TAG || tags.includes(name)) return;
  tags.push(name);
  $('tagName').value = '';
  afterTagChange();
};
$('tagDone').onclick = () => $('tagDialog').close();

/* ---------- 備份 ---------- */

$('exportBtn').onclick = async () => {
  $('backupText').value = JSON.stringify({ tags, phrases });
  try {
    await navigator.clipboard.writeText($('backupText').value);
    $('backupStatus').textContent = '已複製，請貼到備忘錄保存。';
  } catch {
    $('backupText').select();
    $('backupStatus').textContent = '請長按上方文字全選、複製。';
  }
};

function importBackup(text) {
  let data;
  try { data = JSON.parse(text); } catch { data = null; }
  if (!Array.isArray(data?.phrases) || !Array.isArray(data?.tags)) {
    $('backupStatus').textContent = '內容不是完整的備份，請確認貼上或選取的是匯出的資料。';
    return;
  }
  const ids = new Set(phrases.map((p) => p.id));
  const added = data.phrases.filter((p) =>
    p && typeof p.id === 'string' && LANGS[p.src] && typeof p.texts?.[p.src] === 'string' && !ids.has(p.id));
  phrases.push(...added);
  tags = [...new Set([...tags, ...data.tags.filter((t) => typeof t === 'string')])];
  afterTagChange();
  $('backupStatus').textContent = `已匯入 ${added.length} 句。`;
}

$('importBtn').onclick = () => importBackup($('backupText').value);
$('fileImport').onchange = async (e) => {
  const file = e.target.files[0];
  if (file) importBackup(await file.text());
  e.target.value = '';
};
$('fileExport').onclick = async () => {
  const file = new File([JSON.stringify({ tags, phrases })], 'translator-backup.json', { type: 'application/json' });
  // iPhone 用分享選單存到「檔案」；其他裝置直接下載
  if (isIOS && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); } catch { /* 使用者取消 */ }
    return;
  }
  const a = el('a', { href: URL.createObjectURL(file), download: file.name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  $('backupStatus').textContent = '已下載備份檔。';
};

$('srcMine').onclick = () => setSource('mine');
$('srcBuiltin').onclick = () => setSource('builtin');
$('search').oninput = () => renderPhrases();

/* ---------- 分頁 ---------- */

function showView(name) {
  $('translateView').hidden = name !== 'translate';
  $('phraseView').hidden = name !== 'phrases';
  $('tabTranslate').setAttribute('aria-pressed', name === 'translate');
  $('tabPhrases').setAttribute('aria-pressed', name === 'phrases');
  $('phraseStatus').textContent = '';
  if (name === 'phrases') renderPhrases();
  else { renderLangs(); translate(); }
}

$('tabTranslate').onclick = () => showView('translate');
$('tabPhrases').onclick = () => showView('phrases');

buildLangs('phraseLangs', (code) => { tgt = code; });
for (const b of $('phraseLangs').children) {
  const pick = b.onclick;
  b.onclick = () => { pick(); renderPhrases(); };
}
renderPhrases();
