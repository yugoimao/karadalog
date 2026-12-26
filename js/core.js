// 画面の状態・操作の登録・共通の部品
import { today, esc, int, num } from './util.js';

export const state = {
  tab: 'today',
  day: today(),
  sheet: null, // 開いている下からのシート（なければ null）
  focusMetrics: false,
  // 振り返りのグラフ：項目・期間（日数）・タップで選んだ日・表を全部出すか
  trend: { metric: 'weight', range: 30, sel: null, all: false },
};

/** data-act="名前" を付けた要素を押したときの処理 */
export const actions = {};
/** data-input="名前" の入力が変わったときの処理（再描画しない。必要な部分だけ書き換える） */
export const inputs = {};

let renderFn = () => {};
export function setRender(fn) {
  renderFn = fn;
}
export const render = () => renderFn();

let toastTimer;
export function toast(text) {
  const el = document.getElementById('toast');
  el.textContent = text;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 1800);
}

export function openSheet(sheet) {
  state.sheet = sheet;
  render();
  const body = document.querySelector('.sheet-body');
  if (body) body.scrollTop = 0;
}
export function closeSheet() {
  state.sheet = null;
  render();
}

// ---------------------------------------------------------------- 部品

/** 目標バー。100%を80%の位置に置き、125%まで伸ばす */
export function targetBar(c) {
  const ratio = c.target > 0 ? c.value / c.target : 0;
  const width = Math.min(ratio, 1.25) * 80;
  const over = c.upper != null && c.value > c.upper;
  const done = c.upper == null ? c.value >= c.lower : c.value >= c.lower && c.value <= c.upper;
  const rest = c.target - c.value;
  let status;
  if (over) status = `<span class="over">目標より${int(c.value - c.target)}${c.unit}多め</span>`;
  else if (done) status = '<span class="ok">✓ 目標内</span>';
  else status = `あと${int(Math.max(rest, c.lower - c.value))}${c.unit}`;
  return `
    <div class="tbar">
      <div class="tbar-head">
        <span class="tbar-label">${c.label}</span>
        <span class="tbar-value"><b>${int(c.value)}</b> / ${int(c.target)}${c.unit}</span>
      </div>
      <div class="tbar-track">
        <div class="tbar-fill" style="width:${width}%;background:${over ? 'var(--over)' : c.color}"></div>
        <div class="tbar-mark"></div>
      </div>
      <div class="tbar-foot"><span>${c.note || ''}</span><span>${status}</span></div>
    </div>`;
}

export function ring(score, color, size = 108) {
  const r = (size - 12) / 2;
  const len = 2 * Math.PI * r;
  const filled = score == null ? 0 : (len * score) / 100;
  return `
    <svg class="ring" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
      <circle cx="${size / 2}" cy="${size / 2}" r="${r}" stroke="var(--track)" stroke-width="10" fill="none"/>
      <circle cx="${size / 2}" cy="${size / 2}" r="${r}" stroke="${color}" stroke-width="10" fill="none"
        stroke-linecap="round" stroke-dasharray="${filled} ${len}" transform="rotate(-90 ${size / 2} ${size / 2})"/>
      <text x="50%" y="50%" text-anchor="middle" dominant-baseline="central" class="ring-text">${score == null ? '—' : score}</text>
    </svg>`;
}

export function pfcLine(n) {
  return `P${num(n.protein, 0)} F${num(n.fat, 0)} C${num(n.carbs, 0)}`;
}

/** − 数 + の入力 */
export function stepper(act, value, label, extra = '') {
  return `
    <div class="stepper">
      <button class="step-btn" data-act="${act}" data-d="-1" ${extra} aria-label="減らす">−</button>
      <span class="step-value">${label ?? esc(value)}</span>
      <button class="step-btn" data-act="${act}" data-d="1" ${extra} aria-label="増やす">＋</button>
    </div>`;
}

export function sheetFrame(title, body, { back = null, right = '' } = {}) {
  return `
    <div class="sheet-backdrop" data-act="closeSheet"></div>
    <div class="sheet" role="dialog" aria-label="${esc(title)}">
      <div class="sheet-head">
        ${back ? `<button class="link" data-act="${back}">‹ 戻る</button>` : '<span></span>'}
        <h2>${esc(title)}</h2>
        ${right || '<button class="link" data-act="closeSheet">閉じる</button>'}
      </div>
      <div class="sheet-body">${body}</div>
    </div>`;
}

/** 0.5刻みなどの量を、刻みの位置にそろえながら増減する */
export function stepAmount(value, step, direction, min) {
  const eps = 1e-6;
  let next;
  if (direction > 0) next = Math.floor(value / step + eps) * step + step;
  else next = Math.ceil(value / step - eps) * step - step;
  next = Math.round(next * 1000) / 1000;
  return Math.max(min, next);
}

export function splitButtons(act, current) {
  return `<div class="splits">${[2, 3, 4, 5]
    .map((d) => `<button class="chip ${Math.abs(current - 1 / d) < 0.001 ? 'on' : ''}" data-act="${act}" data-v="${1 / d}">1/${d}</button>`)
    .join('')}</div>`;
}
