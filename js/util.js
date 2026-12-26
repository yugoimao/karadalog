// 日付・数値の表示・文字列まわりの小さな道具

// ---- 日付（"2026-12-19" のような文字列で扱う。端末のタイムゾーン） ----
export function dayKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}
export function parseDay(key) {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
}
export const today = () => dayKey(new Date());
export function addDays(key, n) {
  const d = parseDay(key);
  d.setDate(d.getDate() + n);
  return dayKey(d);
}
export function daysBetween(from, to) {
  return Math.round((parseDay(to) - parseDay(from)) / 86400000);
}
/** 週は土曜はじまり */
export function weekStart(key) {
  const d = parseDay(key);
  const weekday = d.getDay(); // 0=日 … 6=土
  return addDays(key, -((weekday + 1) % 7));
}
const WEEKDAYS = ['日', '月', '火', '水', '木', '金', '土'];
export const weekdayLabel = (key) => WEEKDAYS[parseDay(key).getDay()];
export function dayLabel(key) {
  const d = parseDay(key);
  return `${d.getMonth() + 1}/${d.getDate()}`;
}
export function longDayLabel(key) {
  const d = parseDay(key);
  return `${d.getMonth() + 1}月${d.getDate()}日(${WEEKDAYS[d.getDay()]})`;
}
export const dayOfMonth = (key) => parseDay(key).getDate();

// ---- 数値 ----
export function num(value, digits = 1) {
  if (value == null || Number.isNaN(value)) return '—';
  return Number(value).toLocaleString('ja-JP', { minimumFractionDigits: digits, maximumFractionDigits: digits });
}
export const int = (value) => num(value, 0);
export function signed(value, digits = 1) {
  const f = 10 ** digits;
  const r = Math.round(value * f) / f;
  const text = Math.abs(r).toLocaleString('ja-JP', { minimumFractionDigits: digits, maximumFractionDigits: digits });
  return r > 0 ? '+' + text : r < 0 ? '−' + text : text;
}
/** 量の表示。1/3 などは分数、それ以外は小数1桁まで */
export function amount(value) {
  if (Math.round(value) === value) return String(value);
  for (const den of [2, 3, 4, 5, 6]) {
    const n = Math.round(value * den);
    if (n > 0 && Math.abs(n / den - value) < 0.004 && (den !== 2 || n % 2 === 1)) {
      if (den === 2) return num(value, 1);
      const whole = Math.floor(n / den);
      const rest = n % den;
      return whole > 0 ? `${whole}と${rest}/${den}` : `${rest}/${den}`;
    }
  }
  return num(value, value < 1 ? 2 : 1).replace(/\.?0+$/, '');
}
export const clamp01 = (v) => Math.min(1, Math.max(0, v));
export const round1 = (v) => Math.round(v * 10) / 10;

// ---- 栄養 ----
export const ZERO = { kcal: 0, protein: 0, fat: 0, carbs: 0 };
export function addN(a, b) {
  return { kcal: a.kcal + b.kcal, protein: a.protein + b.protein, fat: a.fat + b.fat, carbs: a.carbs + b.carbs };
}
export function scaleN(n, f) {
  return { kcal: n.kcal * f, protein: n.protein * f, fat: n.fat * f, carbs: n.carbs * f };
}
export const sumN = (items) => items.reduce((t, i) => addN(t, i), { ...ZERO });

// ---- 文字列 ----
export function esc(text) {
  return String(text ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}
/** カタカナをひらがなに、英字を小文字に、空白を除く（検索用） */
export function normalize(text) {
  return String(text)
    .replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60))
    .toLowerCase()
    .replace(/\s+/g, '');
}
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
/** 何倍にしたかの表示。半分は「1/2」と書く（量の 0.5 と違い、割合として読みやすいため） */
export const factorText = (v) => (Math.abs(v - 0.5) < 0.004 ? '1/2' : amount(v));
