'use strict';
// 常用句：依場景標籤分類，四種語言的譯文存在手機裡，離線也能看和朗讀。
// 與 app.js 共用 LANGS、store、translateText、speak 等。

const DEFAULT_TAGS = ['交通', '用餐', '購物', '住宿', '緊急'];
const NO_TAG = '未分類';

let tags = store.get('tags', DEFAULT_TAGS);
let phrases = store.get('phrases', []);
let filter = null; // null = 全部
let editing = null; // 編輯中的句子；null = 新增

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

  if (filter !== null && filter !== NO_TAG && !tags.includes(filter)) filter = null;
  const hasUntagged = phrases.some((p) => !tags.includes(p.tag));
  const chips = [[null, '全部'], ...tags.map((t) => [t, t])];
  if (hasUntagged) chips.push([NO_TAG, NO_TAG]);
  $('tagChips').replaceChildren(...chips.map(([value, label]) => {
    const b = el('button', { type: 'button', textContent: label, onclick: () => { filter = value; renderPhrases(); } });
    b.setAttribute('aria-pressed', filter === value);
    return b;
  }));

  const shown = phrases.filter((p) =>
    filter === null || (filter === NO_TAG ? !tags.includes(p.tag) : p.tag === filter));

  if (!shown.length) {
    $('phraseList').replaceChildren(el('p', { className: 'empty', textContent: '還沒有句子。按「＋ 新增句子」，或在翻譯頁按「☆ 存成常用句」。' }));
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
    return el('div', { className: 'card phrase' }, say,
      el('div', { className: 'actions' },
        el('span', { className: 'tag', textContent: tags.includes(p.tag) ? p.tag : NO_TAG }),
        el('button', { type: 'button', textContent: '放大', onclick: () => {
          if (!p.texts[tgt]) return;
          $('bigText').textContent = p.texts[tgt];
          $('bigView').hidden = false;
        } }),
        el('button', { type: 'button', textContent: '編輯', onclick: () => openEditor(p) })));
  }));
}

/* ---------- 新增／編輯 ---------- */

function fillTagSelect(selected) {
  $('phraseTag').replaceChildren(...[...tags, NO_TAG].map((t) => el('option', { value: t, textContent: t })));
  $('phraseTag').value = tags.includes(selected) ? selected : NO_TAG;
}

function openEditor(phrase) {
  editing = phrase;
  $('editorTitle').textContent = phrase ? '編輯句子' : '新增句子';
  fillTagSelect(phrase ? phrase.tag : filter ?? tags[0]);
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

$('importBtn').onclick = () => {
  let data;
  try { data = JSON.parse($('backupText').value); } catch { data = null; }
  if (!Array.isArray(data?.phrases) || !Array.isArray(data?.tags)) {
    $('backupStatus').textContent = '請先把備份文字貼到上方欄位。';
    return;
  }
  const ids = new Set(phrases.map((p) => p.id));
  const added = data.phrases.filter((p) =>
    p && typeof p.id === 'string' && LANGS[p.src] && typeof p.texts?.[p.src] === 'string' && !ids.has(p.id));
  phrases.push(...added);
  tags = [...new Set([...tags, ...data.tags.filter((t) => typeof t === 'string')])];
  afterTagChange();
  $('backupStatus').textContent = `已匯入 ${added.length} 句。`;
};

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
