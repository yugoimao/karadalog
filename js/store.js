// データの保存。すべてこの端末のブラウザの中（localStorage）だけに置き、どこにも送らない。
import { uid } from './util.js';

const KEY = 'karadalog.v1';

function emptyData() {
  return {
    version: 1,
    profile: null, // 最初の設定が済むまで null
    foods: [], // { id, day, loggedAt, meal, name, servings, kcal, protein, fat, carbs, source, components? }
    workouts: [], // { id, day, loggedAt, parts: [], minutes, exercises: [{ name, kind, amount, sets }] }
    metrics: {}, // { "2026-12-19": { weightKg, bodyFatPercent, steps, sleepMinutes } }
    myFoods: [], // { id, name, servingLabel, kcal, protein, fat, carbs, components?, lastUsedAt }
    templates: [], // { id, name, items: [draft] }
    catalogHistory: {}, // { foodId: { unitLabel, amount, usedAt } }
    customExercises: [], // { name, part, kind }
    exerciseLast: {}, // { name: [amount, sets] }
    settings: { addMode: 'catalog' },
  };
}

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return emptyData();
    return { ...emptyData(), ...JSON.parse(raw) };
  } catch {
    return emptyData();
  }
}

export const db = load();

export function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(db));
  } catch (e) {
    alert('保存できませんでした。端末の空き容量を確認してください。');
  }
}

/** ブラウザが勝手にデータを消さないよう頼む（ホーム画面に追加していると通りやすい） */
export async function requestPersistence() {
  try {
    if (navigator.storage && navigator.storage.persist) await navigator.storage.persist();
  } catch {}
}

// ---- 食事 ----
export function addFood(day, meal, draft) {
  db.foods.push({
    id: uid(), day, meal, loggedAt: Date.now(),
    name: draft.name, servings: draft.servings ?? 1,
    kcal: draft.n.kcal, protein: draft.n.protein, fat: draft.n.fat, carbs: draft.n.carbs,
    source: draft.source, components: draft.components || undefined,
  });
}
export const foodDraft = (f) => ({
  name: f.name, servings: f.servings, source: f.source, components: f.components,
  n: { kcal: f.kcal, protein: f.protein, fat: f.fat, carbs: f.carbs },
});
export const foodsOn = (day) => db.foods.filter((f) => f.day === day).sort((a, b) => a.loggedAt - b.loggedAt);
export function removeFood(id) {
  db.foods = db.foods.filter((f) => f.id !== id);
}

// ---- 筋トレ ----
export const workoutsOn = (day) => db.workouts.filter((w) => w.day === day);

// ---- 体・活動（手入力） ----
export const metricsOn = (day) => db.metrics[day] || {};
export function setMetric(day, field, value) {
  const m = { ...(db.metrics[day] || {}) };
  if (value == null || value === '' || Number.isNaN(value)) delete m[field];
  else m[field] = value;
  if (Object.keys(m).length) db.metrics[day] = m;
  else delete db.metrics[day];
}

// ---- バックアップ ----
export function exportJSON() {
  return JSON.stringify(db, null, 1);
}
export function importJSON(text) {
  const data = JSON.parse(text);
  if (!data || data.version !== 1 || !Array.isArray(data.foods)) throw new Error('カラダログのバックアップではありません');
  const fresh = { ...emptyData(), ...data };
  for (const key of Object.keys(db)) delete db[key];
  Object.assign(db, fresh);
  save();
}
export function resetAll() {
  for (const key of Object.keys(db)) delete db[key];
  Object.assign(db, emptyData());
  save();
}
