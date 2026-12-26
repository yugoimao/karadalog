// 起動・描画・タップや入力の受け取り
import { db, save, setMetric, exportJSON, importJSON, resetAll, requestPersistence, foodsOn, workoutsOn, metricsOn } from './store.js';
import { today, addDays, int, num } from './util.js';
import { state, actions, inputs, setRender, render, toast, closeSheet } from './core.js';
import { todayView, logView, trendsView, settingsView, setupView } from './views.js';
import { renderSheet, openAddFood, mealForNow } from './sheets.js';
import { evaluate, workoutMinutesByDay, workoutLabel } from './logic.js';
import { SOURCE_LABELS, mealLabel } from './presets.js';

const TABS = [
  ['today', '今日', '<path d="M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm0 4v5l3 2"/>'],
  ['log', '記録', '<path d="M5 4h14v16H5z"/><path d="M9 9h6M9 13h6M9 17h3"/>'],
  ['trends', '振り返り', '<path d="M4 19V5M4 19h16"/><path d="m7 15 4-4 3 3 5-6"/>'],
  ['settings', '設定', '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9 7 7M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1"/>'],
];

let setupDraft = { sex: 'male', stepGoal: 8000, weeklyWorkoutGoal: 2 };

function draw() {
  const main = document.getElementById('main');
  const nav = document.getElementById('tabs');
  const sheet = document.getElementById('sheetRoot');
  if (!db.profile) {
    main.innerHTML = setupView(setupDraft);
    nav.hidden = true;
    sheet.innerHTML = '';
    return;
  }
  nav.hidden = false;
  const scrollY = window.scrollY;
  const view = { today: todayView, log: logView, trends: trendsView, settings: settingsView }[state.tab];
  main.innerHTML = view();
  nav.innerHTML = TABS.map(
    ([id, label, icon]) => `
    <button class="tab ${state.tab === id ? 'on' : ''}" data-act="tab" data-v="${id}">
      <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${icon}</svg>
      <span>${label}</span>
    </button>`,
  ).join('');

  // シートを開き直すたびにスクロール位置が戻らないよう、中身だけ差し替える
  const prev = sheet.querySelector('.sheet-body');
  const prevScroll = prev ? prev.scrollTop : 0;
  const hadSheet = !!prev;
  sheet.innerHTML = renderSheet();
  const next = sheet.querySelector('.sheet-body');
  if (next && hadSheet) next.scrollTop = prevScroll;
  document.body.classList.toggle('sheet-open', !!state.sheet);
  if (!state.sheet) window.scrollTo(0, scrollY);

  if (state.focusMetrics) {
    state.focusMetrics = false;
    const target = document.getElementById('metrics');
    if (target) target.scrollIntoView({ block: 'start' });
    const field = document.querySelector(`[data-field="${state.focusField || 'weightKg'}"]`);
    if (field) setTimeout(() => field.focus(), 250);
  }
}
setRender(draw);

// ---------------------------------------------------------------- 操作

document.addEventListener('click', (event) => {
  const el = event.target.closest('[data-act]');
  if (!el || el.disabled) return;
  const fn = actions[el.dataset.act];
  if (fn) {
    event.preventDefault();
    fn(el, event);
  }
});
document.addEventListener('input', (event) => {
  const el = event.target.closest('[data-input]');
  if (el && inputs[el.dataset.input] && el.type !== 'file' && el.type !== 'checkbox') inputs[el.dataset.input](el, 'input');
});
document.addEventListener('change', (event) => {
  const el = event.target.closest('[data-input]');
  if (!el) return;
  const fn = inputs[el.dataset.input];
  if (fn && (el.type === 'file' || el.type === 'checkbox')) fn(el, 'change');
  const done = inputs[el.dataset.input + 'Done'];
  if (done) done(el);
});

actions.tab = (el) => {
  state.tab = el.dataset.v;
  render();
  window.scrollTo(0, 0);
};
actions.trendMetric = (el) => {
  Object.assign(state.trend, { metric: el.dataset.v, sel: null, all: false });
  render();
};
actions.trendRange = (el) => {
  Object.assign(state.trend, { range: Number(el.dataset.v), sel: null, all: false });
  render();
};
actions.trendSel = (el) => {
  state.trend.sel = el.dataset.day || null;
  render();
};
actions.trendAll = () => {
  state.trend.all = !state.trend.all;
  render();
};
actions.pickDay = (el) => {
  state.day = el.dataset.day;
  render();
};
actions.shiftWeek = (el) => {
  const next = addDays(state.day, Number(el.dataset.d));
  state.day = next > today() ? today() : next;
  render();
};
// まとめる画面は、入れた中身を失わないよう確認してから閉じる
actions.closeSheet = () => (state.sheet && state.sheet.type === 'group' ? actions.groupCancel() : closeSheet());
actions.addFood = (el) => openAddFood(el.dataset.meal);
actions.quickAdd = () => openAddFood(state.day === today() ? mealForNow() : 'lunch', 'quick');
actions.goMetrics = (el) => {
  state.tab = 'log';
  state.focusMetrics = true;
  state.focusField = el.dataset.field === 'sleep' ? null : el.dataset.field;
  render();
};

// ---- 体と活動（手入力） ----
const LIMITS = { weightKg: [20, 250], bodyFatPercent: [2, 70], steps: [0, 100000] };
inputs.metric = () => {};
inputs.metricDone = (el) => {
  const field = el.dataset.field;
  const raw = el.value.trim();
  if (raw === '') {
    setMetric(state.day, field, null);
    save();
    toast('消しました');
    return;
  }
  let v = parseFloat(raw);
  const [min, max] = LIMITS[field];
  if (!(v >= min && v <= max)) {
    toast(`${min}〜${max}の間で入れてください`);
    el.value = metricsOn(state.day)[field] ?? '';
    return;
  }
  v = field === 'steps' ? Math.round(v) : Math.round(v * 10) / 10;
  setMetric(state.day, field, v);
  save();
  el.value = v;
  // 次の欄をタップしたときにキーボードが閉じないよう、ここでは画面全体を描き直さない
  toast('保存しました');
};
inputs.sleep = () => {};
inputs.sleepDone = () => {
  const h = document.querySelector('[data-input="sleep"][data-part="h"]').value.trim();
  const m = document.querySelector('[data-input="sleep"][data-part="m"]').value.trim();
  if (h === '' && m === '') {
    setMetric(state.day, 'sleepMinutes', null);
  } else {
    const minutes = (parseInt(h, 10) || 0) * 60 + (parseInt(m, 10) || 0);
    if (minutes > 16 * 60) {
      toast('16時間までで入れてください');
      return;
    }
    setMetric(state.day, 'sleepMinutes', minutes || null);
  }
  save();
  toast('保存しました');
};

// ---- 設定 ----
const PROFILE_LIMITS = {
  heightCm: [100, 230], birthYear: [1920, 2020], stepGoal: [1000, 30000],
  weeklyWorkoutGoal: [0, 7], proteinTargetG: [30, 250], fatTargetG: [15, 150],
};
inputs.profile = () => {};
inputs.profileDone = (el) => {
  const key = el.dataset.key;
  const v = parseFloat(el.value);
  const [min, max] = PROFILE_LIMITS[key];
  if (!(v >= min && v <= max)) {
    toast(`${min}〜${max}の間で入れてください`);
    el.value = db.profile[key];
    return;
  }
  db.profile[key] = key === 'heightCm' ? Math.round(v * 10) / 10 : Math.round(v);
  save();
  toast('保存しました');
};
actions.setSex = (el) => {
  db.profile.sex = el.dataset.v;
  save();
  render();
};
actions.setPhase = (el) => {
  db.profile.phase = el.dataset.v;
  save();
  render();
};
actions.deleteMyFood = (el) => {
  const f = db.myFoods.find((x) => x.id === el.dataset.id);
  if (!confirm(`マイ食品「${f.name}」を削除しますか？（記録済みの食事は残ります）`)) return;
  db.myFoods = db.myFoods.filter((x) => x.id !== f.id);
  save();
  render();
};

function download(name, text, type) {
  const blob = new Blob([text], { type });
  const file = new File([blob], name, { type });
  // iPhoneは共有シートから「ファイルに保存」やLINE・メールに送れる
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    navigator.share({ files: [file], title: name }).catch(() => {});
    return;
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    URL.revokeObjectURL(a.href);
    a.remove();
  }, 1000);
}

actions.exportBackup = () => {
  db.lastBackupAt = Date.now();
  save();
  download(`karadalog-backup-${today()}.json`, exportJSON(), 'application/json');
  render();
};
inputs.importBackup = async (el) => {
  const file = el.files && el.files[0];
  if (!file) return;
  try {
    const text = await file.text();
    if (db.profile && !confirm('今の記録を、バックアップの内容で置き換えます。よろしいですか？')) return;
    importJSON(text);
    toast('バックアップを読み込みました');
    state.tab = 'today';
    state.day = today();
    render();
  } catch (e) {
    alert('読み込めませんでした：' + e.message);
  } finally {
    el.value = '';
  }
};

const csvCell = (v) => {
  const s = v == null ? '' : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
actions.exportCSV = () => {
  const profile = db.profile;
  const minutes = workoutMinutesByDay();
  const days = new Set([...db.foods.map((f) => f.day), ...db.workouts.map((w) => w.day), ...Object.keys(db.metrics)]);
  const sorted = [...days].sort();
  const daily = [['日付', '点数', '摂取kcal', '目標kcal', 'たんぱく質g', '脂質g', '炭水化物g', '体重kg', '体脂肪率%', '歩数', '睡眠分', '筋トレ部位', '筋トレ分', '筋トレ種目']];
  for (const d of sorted) {
    const e = evaluate(d, profile, minutes);
    const m = metricsOn(d);
    const ws = workoutsOn(d);
    daily.push([
      d, e.hasRecords ? e.total : '', Math.round(e.intake.kcal), e.targets ? e.targets.kcal : '',
      num(e.intake.protein, 1), num(e.intake.fat, 1), num(e.intake.carbs, 1),
      m.weightKg ?? '', m.bodyFatPercent ?? '', m.steps ?? '', m.sleepMinutes ?? '',
      ws.map(workoutLabel).join('・'), ws.reduce((a, w) => a + w.minutes, 0) || '',
      ws.flatMap((w) => (w.exercises || []).map((x) => x.name)).join('・'),
    ]);
  }
  const meals = [['日付', '食事', '名前', '量', 'kcal', 'たんぱく質g', '脂質g', '炭水化物g', '入れ方']];
  for (const f of [...db.foods].sort((a, b) => (a.day + a.loggedAt).localeCompare(b.day + b.loggedAt))) {
    const name = f.components ? `${f.name}［${f.components.map((c) => c.name).join('・')}］` : f.name;
    meals.push([f.day, mealLabel(f.meal), name, Math.round((f.servings ?? 1) * 100) / 100, Math.round(f.kcal), num(f.protein, 1), num(f.fat, 1), num(f.carbs, 1), SOURCE_LABELS[f.source] || '']);
  }
  const toCSV = (rows) => '﻿' + rows.map((r) => r.map(csvCell).join(',')).join('\r\n');
  download(`karadalog-daily-${today()}.csv`, toCSV(daily), 'text/csv');
  setTimeout(() => download(`karadalog-meals-${today()}.csv`, toCSV(meals), 'text/csv'), 600);
};
actions.resetAll = () => {
  if (!confirm('すべての記録と設定を消します。元に戻せません。先にバックアップを書き出しましたか？')) return;
  if (!confirm('本当に消しますか？')) return;
  resetAll();
  setupDraft = { sex: 'male', stepGoal: 8000, weeklyWorkoutGoal: 2 };
  state.tab = 'today';
  render();
};

// ---- 最初の設定 ----
inputs.setup = (el) => {
  setupDraft[el.dataset.key] = el.value;
};
actions.setupSex = (el) => {
  setupDraft.sex = el.dataset.v;
  render();
};
actions.finishSetup = () => {
  const d = setupDraft;
  const height = parseFloat(d.heightCm);
  const year = parseInt(d.birthYear, 10);
  const weight = parseFloat(d.weightKg);
  const fat = d.bodyFatPercent === '' || d.bodyFatPercent == null ? null : parseFloat(d.bodyFatPercent);
  const error = document.getElementById('setupError');
  const thisYear = new Date().getFullYear();
  if (!(height >= 100 && height <= 230)) return (error.textContent = '身長を入れてください（100〜230cm）');
  if (!(year >= 1920 && year <= thisYear - 10)) return (error.textContent = '生まれた年を西暦で入れてください（例 1965）');
  if (!(weight >= 20 && weight <= 250)) return (error.textContent = '今の体重を入れてください');
  if (fat != null && !(fat >= 2 && fat <= 70)) return (error.textContent = '体脂肪率は2〜70%で入れてください（分からなければ空のまま）');
  // たんぱく質は体重×1.3g、脂質は体重×0.55g（5g単位）を最初の目安にする
  const round5 = (v) => Math.round(v / 5) * 5;
  db.profile = {
    heightCm: Math.round(height * 10) / 10,
    birthYear: year,
    sex: d.sex,
    stepGoal: Math.round(parseFloat(d.stepGoal) || 8000),
    weeklyWorkoutGoal: Math.min(7, Math.max(0, parseInt(d.weeklyWorkoutGoal, 10) || 2)),
    proteinTargetG: Math.max(50, round5(weight * 1.3)),
    fatTargetG: Math.max(30, round5(weight * 0.55)),
    phase: 'auto',
    createdAt: Date.now(),
  };
  setMetric(today(), 'weightKg', Math.round(weight * 10) / 10);
  if (fat != null) setMetric(today(), 'bodyFatPercent', Math.round(fat * 10) / 10);
  save();
  requestPersistence();
  state.tab = 'today';
  state.day = today();
  render();
  toast('準備ができました');
};

// ---------------------------------------------------------------- 起動

// 日付が変わったら今日に合わせる（開きっぱなしのとき用）
let lastToday = today();
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return;
  const t = today();
  if (t !== lastToday) {
    if (state.day === lastToday) state.day = t;
    lastToday = t;
    render();
  }
});

render();
requestPersistence();

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
