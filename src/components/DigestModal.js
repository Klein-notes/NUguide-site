// src/components/DigestModal.js
//
// 數值對照 (2026-12-08)：卡片資料庫、選擇卡片的篩選上方「數值對照」按鈕開的視窗。
// - 只列目前篩選剩下的卡，順序跟卡片列表一樣；不顯示角色名、卡片名。
// - 每張卡一列：左邊頭像（照 skill-digest.json 的 face 範圍裁卡片原圖）＋
//   頭像正下方的稀有度字；右邊照「點選 Tag 的先後」每個 Tag 一段：Tag 名稱
//   小標籤＋精簡內容（百分比金色粗體）。沒整理過的 Tag 寫「尚未整理」。
// - 點頭像開「卡片資訊」，疊在這個視窗上面；關掉回到這裡（捲動位置不變）。
// - 視窗高度隨內容、有上限；標題列固定，只有列表捲動（捲軸隱藏），需要捲動
//   時底部 48px 漸層淡出，捲到底消失。
// 精簡內容只有這裡讀（data/skill-digest.json），格式見交接文件「數值對照」。
import { loadJSON, resolveAsset } from '../core/dataLoader.js';
import { openModal } from './Modal.js';
import { showCardInfoModal } from './CardInfoModal.js';
import { createOwnedToggle } from './OwnedToggle.js';
import { highlightTagLabel } from './TagPicker.js';
import { sanitizeNoteHtml } from '../core/sanitizeNote.js';

const DIGEST_PATH = 'data/skill-digest.json';

// 精簡內容可以是純文字，或站主在後台上過色的 HTML（只留顏色，sanitizeNote.js 過濾）。
// 百分比數字（例如 25%、12.5%）預設金色粗體；站主手動上過色的字以手動的為準。
const PCT_RE = /\d+(?:\.\d+)?%/g;
export function colorizeDigest(root, className = 'dg-pc') {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const texts = [];
  for (let n = walker.nextNode(); n; n = walker.nextNode()) texts.push(n);
  for (const node of texts) {
    let colored = false;
    for (let el = node.parentElement; el && el !== root; el = el.parentElement) {
      if (el.style.color || el.getAttribute('color') || el.classList.contains(className)) { colored = true; break; }
    }
    if (colored) continue;
    const text = node.nodeValue;
    PCT_RE.lastIndex = 0;
    if (!PCT_RE.test(text)) continue;
    const frag = document.createDocumentFragment();
    let last = 0;
    text.replace(PCT_RE, (m, offset) => {
      if (offset > last) frag.appendChild(document.createTextNode(text.slice(last, offset)));
      const span = document.createElement('span');
      span.className = className;
      span.dataset.auto = '1';
      span.textContent = m;
      frag.appendChild(span);
      last = offset + m.length;
      return m;
    });
    if (last < text.length) frag.appendChild(document.createTextNode(text.slice(last)));
    node.replaceWith(frag);
  }
}
export function renderDigestText(el, value) {
  el.innerHTML = sanitizeNoteHtml(value);
  colorizeDigest(el);
}

// 沒有 face 的卡（站主 2026-12-08 定）：先置中——正方形邊長等於原圖寬，水平、
// 垂直都置中；之後站主在後台「數值對照」頁自己調
function fallbackFace(w, h) {
  const s = Math.min(w, h);
  return { x: (w - s) / 2, y: (h - s) / 2, s };
}

// 頭像：卡片原圖照 face 範圍（原圖像素）裁成正方形，不另存小圖
function renderFace(card, rarity, face, onClick) {
  const box = document.createElement('button');
  box.type = 'button';
  box.className = 'dg-face';
  box.setAttribute('aria-label', '卡片資訊');
  if (rarity && rarity.color) box.style.borderColor = rarity.color;
  const img = document.createElement('img');
  img.alt = '';
  img.draggable = false;
  img.src = resolveAsset(card.image);
  const place = () => {
    const w = (face && face.w) || img.naturalWidth;
    const h = (face && face.h) || img.naturalHeight;
    if (!w || !h) return;
    const f = face || fallbackFace(w, h);
    const inner = box.clientWidth;
    const k = inner / f.s;
    img.style.width = `${w * k}px`;
    img.style.height = `${h * k}px`;
    img.style.left = `${-f.x * k}px`;
    img.style.top = `${-f.y * k}px`;
  };
  if (face && face.w && face.h) requestAnimationFrame(place);
  img.addEventListener('load', place);
  box._place = place;
  box.appendChild(img);
  box.addEventListener('click', onClick);
  return box;
}

/**
 * @param {Object} opts
 * @param {Array} opts.cards - 目前篩選剩下的卡（照卡片列表的順序）
 * @param {string[]} opts.tagIds - 選了的技能 Tag，照點選先後
 * @param {Object} opts.infoMaps - 跟 showCardInfoModal 一樣的 maps（要有 rarityMap、tagMap）
 * @param {{ ids: Set<string>, on: boolean }} [opts.owned] - 「只看持有」(2026-12-25)：有傳才在視窗
 *   上方加開關（電腦在標題列右邊、手機在標題下一行），預設照 on；在視窗裡切換不影響外面
 */
export async function openDigestModal({ cards, tagIds, infoMaps, owned }) {
  const digest = await loadJSON(DIGEST_PATH).catch(() => ({}));
  const { rarityMap, tagMap } = infoMaps;

  const body = document.createElement('div');
  body.className = 'dg-scroll';
  const list = document.createElement('div');
  list.className = 'dg-list';
  body.appendChild(list);

  const faces = [];
  for (const card of cards) {
    const entry = digest[card.id] || {};
    const rarity = rarityMap ? rarityMap.get(card.rarityId) : null;
    const row = document.createElement('div');
    row.className = 'dg-row';
    row.dataset.cardId = card.id;

    const face = renderFace(card, rarity, entry.face, () => showCardInfoModal(card, infoMaps));
    faces.push(face);
    const rar = document.createElement('span');
    rar.className = 'dg-rar';
    rar.textContent = rarity ? rarity.label : '';
    if (rarity && rarity.color) rar.style.color = rarity.color;

    const content = document.createElement('div');
    content.className = 'dg-content';
    for (const tagId of tagIds) {
      const tag = tagMap ? tagMap.get(tagId) : null;
      const line = document.createElement('div');
      line.className = 'dg-line';
      const label = document.createElement('span');
      label.className = 'dg-tag';
      label.innerHTML = highlightTagLabel(tag ? tag.label : tagId);
      const text = document.createElement('span');
      text.className = 'dg-text';
      const value = entry.tags && entry.tags[tagId];
      if (value) renderDigestText(text, value);
      else text.textContent = '尚未整理';
      // 免疫系列（站主 12-08）：只顯示 Tag，不寫內容
      if (tag && tag.group === 'immune') line.append(label);
      else line.append(label, text);
      content.appendChild(line);
    }

    row.append(face, rar, content);
    list.appendChild(row);
  }

  // 「只看持有」：沒有任何一張可以顯示時，列表放一句說明
  const ownedEmpty = document.createElement('div');
  ownedEmpty.className = 'dg-empty';
  ownedEmpty.hidden = true;
  list.appendChild(ownedEmpty);

  const { box, overlay } = openModal({ title: '數值對照', body });
  box.classList.add('modal-digest');
  overlay.classList.add('modal-overlay-digest');

  const header = box.querySelector('.modal-header');
  const hint = document.createElement('div');
  hint.className = 'dg-hint';
  hint.textContent = '★ 點頭像可顯示「卡片資訊」';
  header.appendChild(hint);

  let paintFade = () => {};
  if (owned) {
    const ids = owned.ids || new Set();
    const toggle = createOwnedToggle('只看持有', applyOwned);
    const inHead = toggle.make();
    inHead.classList.add('dg-owned');
    const closeBtn = header.querySelector('.modal-close');
    header.insertBefore(inHead, closeBtn);
    const ownedRow = document.createElement('div');
    ownedRow.className = 'dg-owned-row';
    ownedRow.appendChild(toggle.make());
    header.after(ownedRow);
    toggle.set(!!owned.on);
    function applyOwned(on) {
      let shown = 0;
      for (const row of list.querySelectorAll('.dg-row')) {
        row.hidden = on && !ids.has(row.dataset.cardId);
        if (!row.hidden) shown++;
      }
      ownedEmpty.hidden = shown > 0;
      ownedEmpty.textContent = ids.size ? '篩選結果裡沒有持有的卡片。' : '還沒有持有卡片，到「我的隊伍 → 持有卡片」選取。';
      body.scrollTop = 0;
      requestAnimationFrame(() => { faces.forEach((f) => f._place()); paintFade(); });
    }
    applyOwned(!!owned.on);
  }

  // 底部漸層淡出：需要捲動、而且還沒捲到底時才出現
  const fade = document.createElement('div');
  fade.className = 'dg-fade';
  body.parentNode.appendChild(fade);
  paintFade = () => {
    const more = body.scrollHeight - body.clientHeight - body.scrollTop > 1;
    fade.hidden = !more;
  };
  body.addEventListener('scroll', paintFade, { passive: true });
  const onResize = () => { faces.forEach((f) => f._place()); paintFade(); };
  window.addEventListener('resize', onResize);
  const stopResize = new MutationObserver(() => {
    if (!overlay.isConnected) { window.removeEventListener('resize', onResize); stopResize.disconnect(); }
  });
  stopResize.observe(document.body, { childList: true });
  requestAnimationFrame(paintFade);
}
