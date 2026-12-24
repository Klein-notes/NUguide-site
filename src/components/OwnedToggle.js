// src/components/OwnedToggle.js
//
// 「只看持有」開關 (2026-12-25，畫布「持有卡片③～⑧」)。同一個開關會在電腦版
// 篩選欄和手機版篩選列各放一顆（兩邊只會顯示一邊），所以用一個控制器管
// 狀態，make() 每呼叫一次做一顆，按任何一顆都會一起變。
// 只有前台傳 ownedIds 的地方才會做出來，後台不受影響。

export function createOwnedToggle(label, onChange) {
  let on = false;
  let els = [];

  function paint() {
    els = els.filter((b) => b.isConnected || !b._placed);
    for (const b of els) {
      b.classList.toggle('is-on', on);
      b.setAttribute('aria-checked', String(on));
    }
  }

  function set(v, fire) {
    const next = !!v;
    if (next === on) return;
    on = next;
    paint();
    if (fire && onChange) onChange(on);
  }

  function make() {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'owned-tg';
    b.setAttribute('role', 'switch');
    const track = document.createElement('i');
    track.setAttribute('aria-hidden', 'true');
    const text = document.createElement('span');
    text.textContent = label;
    b.append(track, text);
    b.addEventListener('click', () => set(!on, true));
    // 放進畫面之後才會被清掉（重設時整個篩選欄重畫，舊的那顆就不用再管）
    requestAnimationFrame(() => { b._placed = true; });
    els.push(b);
    paint();
    return b;
  }

  return {
    make,
    isOn: () => on,
    /** 程式改狀態（例如按「重設」時關掉）；不會觸發 onChange */
    set: (v) => set(v, false),
  };
}
