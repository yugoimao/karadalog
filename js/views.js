// 4つのタブと最初の設定画面
import { db, foodsOn, workoutsOn, metricsOn } from './store.js';
import {
  today, addDays, weekStart, weekdayLabel, dayOfMonth, longDayLabel, dayLabel, esc, int, num, signed, sumN,
} from './util.js';
import {
  evaluate, intakeChecks, scoreColor, adviceFor, remainingFor, series, average, weeklyChange, latestBefore,
  workoutLabel, exerciseText, PHASES, workoutMinutesByDay, workoutCountInWeek, componentsText, movingAverage,
} from './logic.js';
import { MEALS, EXERCISE_KINDS } from './presets.js';
import { state, targetBar, ring, pfcLine } from './core.js';

// ---------------------------------------------------------------- 共通：週の帯

function weekStrip(profile, minutes) {
  // 選んだ日の週（土曜はじまり）を出す。今週は今日までの7日間にして、先の日を並べない
  const t = today();
  const weekEnd = addDays(weekStart(state.day), 6);
  const end = weekEnd > t ? t : weekEnd;
  const days = Array.from({ length: 7 }, (_, i) => addDays(end, i - 6));
  const canNext = end < t;
  const cells = days
    .map((d) => {
      const future = d > t;
      const e = future ? null : evaluate(d, profile, minutes);
      const color = e && e.hasRecords ? scoreColor(e.total) : 'transparent';
      return `
        <button class="wday ${d === state.day ? 'sel' : ''} ${d === t ? 'is-today' : ''}" data-act="pickDay" data-day="${d}" ${future ? 'disabled' : ''}>
          <span class="wd">${weekdayLabel(d)}</span>
          <span class="dn">${dayOfMonth(d)}</span>
          <span class="dot" style="background:${color}"></span>
        </button>`;
    })
    .join('');
  return `
    <div class="week">
      <button class="wnav" data-act="shiftWeek" data-d="-7" aria-label="前の週">‹</button>
      <div class="wdays">${cells}</div>
      <button class="wnav" data-act="shiftWeek" data-d="7" ${canNext ? '' : 'disabled'} aria-label="次の週">›</button>
    </div>`;
}

function dayTitle() {
  const t = today();
  const rel = state.day === t ? '今日' : state.day === addDays(t, -1) ? '昨日' : '';
  return `<div class="day-title">${rel ? `<span class="rel">${rel}</span>` : ''}${longDayLabel(state.day)}${
    state.day !== t ? ' <button class="link small" data-act="pickDay" data-day="' + t + '">今日へ</button>' : ''
  }</div>`;
}

// ---------------------------------------------------------------- 今日

export function todayView() {
  const profile = db.profile;
  const minutes = workoutMinutesByDay();
  const e = evaluate(state.day, profile, minutes);
  const t = e.targets;
  const isToday = state.day === today();
  const m = metricsOn(state.day);

  let hero;
  if (!t) {
    hero = `
      <div class="card hero">
        <p class="lead">体重を1回入れると、1日のカロリーとたんぱく質の目標が出ます。</p>
        <button class="btn primary" data-act="goMetrics">体重を入れる</button>
      </div>`;
  } else {
    const phase = PHASES[t.phase];
    const rest = t.kcal - e.intake.kcal;
    hero = `
      <div class="card hero">
        <div class="hero-top">
          ${ring(e.hasRecords ? e.total : null, e.hasRecords ? scoreColor(e.total) : 'var(--track)')}
          <div class="hero-text">
            <div class="muted small">${isToday ? '今日の点数（いまの時点）' : 'この日の点数'}</div>
            <div class="hero-kcal"><b>${int(e.intake.kcal)}</b><span> / ${int(t.kcal)}kcal</span></div>
            <div class="hero-rest">${rest >= 0 ? `あと <b>${int(rest)}</b>kcal` : `<span class="over">${int(-rest)}kcal オーバー</span>`}</div>
            <span class="badge">${phase.label}</span>
          </div>
        </div>
        ${intakeChecks(e.intake, t).map(targetBar).join('')}
        <p class="tiny muted">目標＝ふだんの消費（${int(t.expenditure)}kcal）${phase.factorText}${t.usedSteps ? '' : '。歩数を入れると、ふだんの消費がもっと正確になります'}</p>
      </div>`;
  }

  // 体と活動
  const weights = series('weightKg');
  const fats = series('bodyFatPercent');
  const prevW = latestBefore(weights, state.day);
  const prevF = latestBefore(fats, state.day);
  const wChange = m.weightKg != null ? weeklyChange(weights, state.day) : null;
  const bmi = m.weightKg != null ? m.weightKg / (profile.heightCm / 100) ** 2 : null;
  const lean = m.weightKg != null && m.bodyFatPercent != null ? m.weightKg * (1 - m.bodyFatPercent / 100) : null;
  const card = (label, value, unit, caption, field) => `
    <button class="metric" data-act="goMetrics" data-field="${field}">
      <span class="metric-label">${label}</span>
      <span class="metric-value">${value == null ? '<span class="muted">—</span>' : `${value}<small>${unit}</small>`}</span>
      <span class="metric-cap">${caption}</span>
    </button>`;
  const prevCap = (p, unit) => (p ? `前回 ${num(p.value, 1)}${unit}（${dayLabel(p.day)}）` : '未入力');
  const sleep = m.sleepMinutes;
  const body = `
    <div class="section-head"><h3>体と活動</h3><button class="link" data-act="goMetrics">${m.weightKg == null && isToday ? '今日の体重を入れる' : '入力・修正'}</button></div>
    <div class="metrics">
      ${card('体重', m.weightKg != null ? num(m.weightKg, 1) : null, 'kg', m.weightKg != null ? (wChange != null ? `7日平均 先週比 ${signed(wChange)}kg` : 'この日の記録') : prevCap(prevW, 'kg'), 'weightKg')}
      ${card('体脂肪率', m.bodyFatPercent != null ? num(m.bodyFatPercent, 1) : null, '%', m.bodyFatPercent != null ? (lean != null ? `除脂肪 ${num(lean, 1)}kg` : '') : prevCap(prevF, '%'), 'bodyFatPercent')}
      ${card('歩数', m.steps != null ? int(m.steps) : null, '歩', `目標 ${int(profile.stepGoal)}歩`, 'steps')}
      ${card('睡眠', sleep ? `${Math.floor(sleep / 60)}<small>時間</small>${sleep % 60}` : null, '分', sleep ? (sleep >= 420 ? 'よく眠れました' : sleep < 360 ? '短め' : '') : '入れると点数に入ります', 'sleep')}
    </div>
    ${bmi != null ? `<p class="tiny muted">BMI ${num(bmi, 1)}</p>` : ''}`;

  // 筋トレ
  const workouts = workoutsOn(state.day);
  const workoutCard = workouts.length
    ? workouts
        .map(
          (w) => `
      <button class="row" data-act="editWorkout" data-id="${w.id}">
        <span class="row-icon">💪</span>
        <span class="row-main"><b>${esc(workoutLabel(w))}</b> ${w.minutes}分
          ${w.exercises && w.exercises.length ? `<span class="sub">${esc(w.exercises.map((x) => x.name).join('・'))}</span>` : ''}</span>
      </button>`,
        )
        .join('')
    : `<div class="row"><span class="row-icon">💪</span><span class="row-main">${e.needsWorkout && isToday ? '<b>今日は筋トレをする日</b><span class="sub">全身20分（スクワット・腕立て・ローイング）が目安</span>' : '記録なし<span class="sub">今週 ' + workoutCountInWeek(state.day) + '/' + profile.weeklyWorkoutGoal + '回</span>'}</span></div>`;

  // 収支
  let energy = '';
  if (e.energy) {
    const en = e.energy;
    energy = `
      <details class="card">
        <summary><b>カロリー収支</b> <span class="${en.balance > 0 ? 'over' : 'ok'}">${signed(en.balance, 0)}kcal</span></summary>
        <table class="kv">
          <tr><td>食べた</td><td>${int(en.intake)}kcal</td></tr>
          <tr><td>基礎代謝</td><td>${int(en.bmr)}kcal</td></tr>
          <tr><td>家事・仕事など</td><td>${int(en.living)}kcal</td></tr>
          <tr><td>歩行（${int(en.steps)}歩）</td><td>${int(en.walking)}kcal</td></tr>
          <tr><td>筋トレ（${en.workoutMinutes}分）</td><td>${int(en.workout)}kcal</td></tr>
          <tr class="sum"><td>使った（推定）</td><td>${int(en.expenditure)}kcal</td></tr>
        </table>
        <p class="tiny muted">目標どおりに食べた場合の収支は ${signed(en.plannedBalance, 0)}kcal。この収支が1週間続くと体重は約${signed((en.balance * 7) / 7200, 2)}kg変わる計算です。</p>
      </details>`;
  }

  // やること
  let todo;
  if (isToday) {
    const items = remainingFor(e, profile);
    todo = `
      <div class="section-head"><h3>まだ残っていること</h3></div>
      <div class="card list">${
        items.length
          ? items.map((i) => `<div class="row"><span class="row-icon">${i.icon}</span><span class="row-main"><b>${esc(i.title)}</b><span class="sub">${esc(i.detail)}</span></span></div>`).join('')
          : '<div class="row"><span class="row-icon">🎉</span><span class="row-main"><b>今日やることは全部できています</b></span></div>'
      }</div>`;
  } else if (e.hasRecords) {
    todo = `
      <div class="section-head"><h3>次の日にやること</h3></div>
      <div class="card list">${adviceFor(e)
        .map((a) => `<div class="row"><span class="row-icon">${a.icon}</span><span class="row-main"><b>${esc(a.title)}</b><span class="sub">${esc(a.reason)}</span></span></div>`)
        .join('')}</div>`;
  } else {
    todo = `<div class="card"><p class="muted">この日は記録がありません。「記録」タブからあとで入れられます。</p></div>`;
  }

  const breakdown = e.hasRecords
    ? `
    <details class="card">
      <summary><b>点数の内訳</b> ${e.total}点</summary>
      ${e.scores
        .map(
          (s) => `
        <div class="score-row">
          <span class="score-label">${{ protein: 'たんぱく質', kcal: 'カロリー', workout: '筋トレ', steps: '歩数', logging: '記録', sleep: '睡眠' }[s.item]}</span>
          <span class="score-bar"><span style="width:${(s.points / s.max) * 100}%;background:${scoreColor((s.points / s.max) * 100)}"></span></span>
          <span class="score-pt">${Math.round(s.points)}/${s.max}</span>
          <span class="score-sum">${esc(s.summary)}</span>
        </div>`,
        )
        .join('')}
      <p class="tiny muted">睡眠を入れた日は110点満点を100点に換算しています。</p>
    </details>`
    : '';

  return `
    ${weekStrip(profile, minutes)}
    ${dayTitle()}
    ${hero}
    ${todo}
    ${body}
    <div class="section-head"><h3>筋トレ</h3><button class="link" data-act="addWorkout">＋ 記録する</button></div>
    <div class="card list">${workoutCard}</div>
    ${energy}
    ${breakdown}`;
}

// ---------------------------------------------------------------- 記録

export function logView() {
  const profile = db.profile;
  const minutes = workoutMinutesByDay();
  const m = metricsOn(state.day);
  const foods = foodsOn(state.day);
  const total = sumN(foods);
  const weights = series('weightKg');
  const prevW = latestBefore(weights, state.day);
  const prevF = latestBefore(series('bodyFatPercent'), state.day);
  const sleepH = m.sleepMinutes != null ? Math.floor(m.sleepMinutes / 60) : '';
  const sleepM = m.sleepMinutes != null ? m.sleepMinutes % 60 : '';

  const metricsCard = `
    <div class="section-head" id="metrics"><h3>体と活動（手入力）</h3><span class="tiny muted">入れるとすぐ保存</span></div>
    <div class="card form-grid">
      <label class="field"><span>体重</span>
        <span class="input-unit"><input type="number" inputmode="decimal" step="0.1" min="20" max="250" data-input="metric" data-field="weightKg" value="${m.weightKg ?? ''}" placeholder="${prevW ? num(prevW.value, 1) : '例 60.0'}"><i>kg</i></span>
      </label>
      <label class="field"><span>体脂肪率 <small>（あれば）</small></span>
        <span class="input-unit"><input type="number" inputmode="decimal" step="0.1" min="2" max="70" data-input="metric" data-field="bodyFatPercent" value="${m.bodyFatPercent ?? ''}" placeholder="${prevF ? num(prevF.value, 1) : '例 20.0'}"><i>%</i></span>
      </label>
      <label class="field"><span>歩数</span>
        <span class="input-unit"><input type="number" inputmode="numeric" step="1" min="0" max="100000" data-input="metric" data-field="steps" value="${m.steps ?? ''}" placeholder="例 8000"><i>歩</i></span>
      </label>
      <label class="field"><span>睡眠 <small>（あれば）</small></span>
        <span class="input-unit two">
          <input type="number" inputmode="numeric" min="0" max="16" data-input="sleep" data-part="h" value="${sleepH}" placeholder="–"><i>時間</i>
          <input type="number" inputmode="numeric" min="0" max="59" step="5" data-input="sleep" data-part="m" value="${sleepM}" placeholder="–"><i>分</i>
        </span>
      </label>
      <p class="tiny muted span2">歩数は夜に、iPhoneなら「ヘルスケア」アプリ、Androidなら「Google Fit」などの歩数を見て入れてください。体重は朝トイレのあとに測るのがおすすめです。</p>
    </div>`;

  const mealBlocks = MEALS.map((meal) => {
    const items = foods.filter((f) => f.meal === meal.id);
    const sub = sumN(items);
    const rows = items
      .map((f) => {
        const comp = componentsText(f.components);
        return `
        <button class="row food" data-act="foodItem" data-id="${f.id}">
          <span class="row-main">${f.source === 'group' ? '🍱 ' : ''}${esc(f.name)}${f.servings && f.servings !== 1 && f.source !== 'catalog' && f.source !== 'hand' ? ` ×${esc(num(f.servings, f.servings % 1 ? 2 : 0).replace(/\.?0+$/, ''))}` : ''}
            ${comp ? `<span class="sub">${esc(comp)}</span>` : ''}
            <span class="sub">${pfcLine(f)}</span></span>
          <span class="row-kcal">${int(f.kcal)}<small>kcal</small></span>
        </button>`;
      })
      .join('');
    return `
      <div class="meal card">
        <div class="meal-head">
          <span class="meal-title">${meal.icon} ${meal.label}</span>
          <span class="meal-kcal">${items.length ? int(sub.kcal) + 'kcal' : ''}</span>
          ${items.length >= 2 ? `<button class="link small" data-act="groupMeal" data-meal="${meal.id}">まとめる</button>` : ''}
          <button class="btn small" data-act="addFood" data-meal="${meal.id}">＋ 追加</button>
        </div>
        ${rows}
      </div>`;
  }).join('');

  const workouts = workoutsOn(state.day);
  const workoutRows = workouts
    .map(
      (w) => `
      <button class="row" data-act="editWorkout" data-id="${w.id}">
        <span class="row-icon">💪</span>
        <span class="row-main"><b>${esc(workoutLabel(w))}</b> ${w.minutes}分
          ${w.exercises && w.exercises.length ? `<span class="sub">${esc(w.exercises.map((x) => exerciseText(x, EXERCISE_KINDS)).join('、'))}</span>` : ''}</span>
      </button>`,
    )
    .join('');

  return `
    ${weekStrip(profile, minutes)}
    ${dayTitle()}
    ${metricsCard}
    <div class="section-head"><h3>食事</h3><span class="tiny muted">合計 ${int(total.kcal)}kcal・${pfcLine(total)}</span></div>
    <button class="card row quick-row" data-act="quickAdd"><span class="row-icon">🍽️</span><span class="row-main"><b>外食などをざっくり追加</b><span class="sub">kcalだけ、またはkcal・PFCを入れるだけ</span></span><span class="chev">›</span></button>
    ${mealBlocks}
    <div class="section-head"><h3>筋トレ</h3><button class="link" data-act="addWorkout">＋ 記録する</button></div>
    <div class="card list">${workoutRows || '<div class="row muted">記録なし</div>'}</div>`;
}

// ---------------------------------------------------------------- 振り返り

function lineChart(points, { avgLine = null, unit = '', digits = 1, height = 150 } = {}) {
  if (points.length < 2) return '<p class="muted small">2日分以上入れるとグラフが出ます。</p>';
  const W = 340;
  const H = height;
  const pad = { l: 34, r: 8, t: 10, b: 20 };
  const all = points.map((p) => p.value).concat(avgLine ? avgLine.map((p) => p.value) : []);
  let min = Math.min(...all);
  let max = Math.max(...all);
  if (max - min < 1) {
    min -= 0.5;
    max += 0.5;
  }
  const first = points[0].day;
  const last = points[points.length - 1].day;
  const span = Math.max(1, (new Date(last) - new Date(first)) / 86400000);
  const x = (d) => pad.l + ((new Date(d) - new Date(first)) / 86400000 / span) * (W - pad.l - pad.r);
  const y = (v) => pad.t + (1 - (v - min) / (max - min)) * (H - pad.t - pad.b);
  const path = (pts) => pts.map((p, i) => `${i ? 'L' : 'M'}${x(p.day).toFixed(1)},${y(p.value).toFixed(1)}`).join('');
  const ticks = [min, (min + max) / 2, max];
  return `
    <svg viewBox="0 0 ${W} ${H}" class="chart">
      ${ticks.map((t) => `<line x1="${pad.l}" x2="${W - pad.r}" y1="${y(t)}" y2="${y(t)}" class="grid"/><text x="${pad.l - 4}" y="${y(t) + 3}" text-anchor="end" class="axis">${num(t, digits)}</text>`).join('')}
      <text x="${pad.l}" y="${H - 4}" class="axis">${dayLabel(first)}</text>
      <text x="${W - pad.r}" y="${H - 4}" text-anchor="end" class="axis">${dayLabel(last)}</text>
      ${points.map((p) => `<circle cx="${x(p.day).toFixed(1)}" cy="${y(p.value).toFixed(1)}" r="2.2" class="pt"/>`).join('')}
      ${avgLine ? `<path d="${path(avgLine)}" class="avg"/>` : `<path d="${path(points)}" class="line"/>`}
    </svg>
    ${avgLine ? `<p class="tiny muted">点：毎日の値　線：7日平均${unit ? `（${unit}）` : ''}</p>` : ''}`;
}

function barChart(bars, { height = 120, targetKey = null } = {}) {
  const W = 340;
  const H = height;
  const pad = { l: 8, r: 8, t: 8, b: 18 };
  const max = Math.max(1, ...bars.map((b) => Math.max(b.value || 0, (targetKey && b[targetKey]) || 0))) * 1.1;
  const bw = (W - pad.l - pad.r) / bars.length;
  const y = (v) => pad.t + (1 - v / max) * (H - pad.t - pad.b);
  return `
    <svg viewBox="0 0 ${W} ${H}" class="chart">
      ${bars
        .map((b, i) => {
          const x = pad.l + i * bw;
          const v = b.value || 0;
          return `
          ${v ? `<rect x="${(x + bw * 0.18).toFixed(1)}" y="${y(v).toFixed(1)}" width="${(bw * 0.64).toFixed(1)}" height="${(H - pad.b - y(v)).toFixed(1)}" rx="3" fill="${b.color}"/>` : ''}
          ${targetKey && b[targetKey] ? `<line x1="${x + 2}" x2="${x + bw - 2}" y1="${y(b[targetKey])}" y2="${y(b[targetKey])}" class="target"/>` : ''}
          ${i % 2 === bars.length % 2 || bars.length <= 7 ? `<text x="${x + bw / 2}" y="${H - 5}" text-anchor="middle" class="axis">${dayOfMonth(b.day)}</text>` : ''}`;
        })
        .join('')}
    </svg>`;
}

export function trendsView() {
  const profile = db.profile;
  const minutes = workoutMinutesByDay();
  const t = today();
  const start = weekStart(t);
  const weekDays = [];
  for (let d = start; d <= t; d = addDays(d, 1)) weekDays.push(d);
  const evals = weekDays.map((d) => evaluate(d, profile, minutes));
  const recorded = evals.filter((e) => e.hasRecords);
  const avg = (arr) => (arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : null);
  const withMeals = evals.filter((e) => foodsOn(e.day).length && e.targets);
  const avgScore = avg(recorded.map((e) => e.total));
  const avgKcal = avg(withMeals.map((e) => e.intake.kcal));
  const avgTarget = avg(withMeals.map((e) => e.targets.kcal));
  const avgProtein = avg(withMeals.map((e) => e.intake.protein));
  const stepsList = weekDays.map((d) => metricsOn(d).steps).filter((s) => s != null);
  const weights = series('weightKg');
  const wChange = weeklyChange(weights, t);
  const workoutCount = workoutCountInWeek(t);

  const summary = `
    <div class="card">
      <div class="muted small">今週（${dayLabel(start)}〜）</div>
      <div class="stats">
        <div><span>平均点</span><b>${avgScore != null ? Math.round(avgScore) : '—'}</b></div>
        <div><span>筋トレ</span><b>${workoutCount}<small>/${profile.weeklyWorkoutGoal}回</small></b></div>
        <div><span>平均カロリー</span><b>${avgKcal != null ? int(avgKcal) : '—'}<small>${avgTarget != null ? ` / ${int(avgTarget)}` : ''}</small></b></div>
        <div><span>平均たんぱく質</span><b>${avgProtein != null ? int(avgProtein) : '—'}<small>g / ${int(profile.proteinTargetG)}</small></b></div>
        <div><span>平均歩数</span><b>${stepsList.length ? int(avg(stepsList)) : '—'}</b></div>
        <div><span>体重（7日平均）</span><b>${wChange != null ? signed(wChange) : '—'}<small>kg 先週比</small></b></div>
      </div>
      ${weeklyComment(withMeals.length, avgKcal, avgTarget, avgProtein, profile, workoutCount, wChange)}
    </div>`;

  const days14 = Array.from({ length: 14 }, (_, i) => addDays(t, i - 13));
  const evals14 = days14.map((d) => evaluate(d, profile, minutes));
  const scoreBars = evals14.map((e) => ({ day: e.day, value: e.hasRecords ? e.total : 0, color: scoreColor(e.total) }));
  const kcalBars = evals14.map((e) => ({
    day: e.day,
    value: foodsOn(e.day).length ? e.intake.kcal : 0,
    target: e.targets ? e.targets.kcal : null,
    color: e.targets && e.intake.kcal > e.targets.kcal * 1.1 ? 'var(--over)' : 'var(--good)',
  }));
  const proteinBars = evals14.map((e) => ({
    day: e.day,
    value: foodsOn(e.day).length ? e.intake.protein : 0,
    target: profile.proteinTargetG,
    color: e.intake.protein >= profile.proteinTargetG ? 'var(--protein)' : 'var(--protein-soft)',
  }));

  const since = addDays(t, -89);
  const w90 = weights.filter((p) => p.day >= since);
  const f90 = series('bodyFatPercent').filter((p) => p.day >= since);
  const lean90 = series('leanMassKg').filter((p) => p.day >= since);

  return `
    <div class="day-title">振り返り</div>
    ${summary}
    <div class="section-head"><h3>点数（14日）</h3></div>
    <div class="card">${barChart(scoreBars)}</div>
    <div class="section-head"><h3>カロリー（14日）</h3><span class="tiny muted">横線＝目標</span></div>
    <div class="card">${barChart(kcalBars, { targetKey: 'target' })}</div>
    <div class="section-head"><h3>たんぱく質（14日）</h3><span class="tiny muted">横線＝目標</span></div>
    <div class="card">${barChart(proteinBars, { targetKey: 'target' })}</div>
    <div class="section-head"><h3>体重（90日）</h3></div>
    <div class="card">${lineChart(w90, { avgLine: movingAverage(w90).filter((p) => p.value != null), unit: 'kg' })}</div>
    ${f90.length ? `<div class="section-head"><h3>体脂肪率（90日）</h3></div><div class="card">${lineChart(f90, { avgLine: movingAverage(f90), unit: '%' })}</div>` : ''}
    ${lean90.length >= 2 ? `<div class="section-head"><h3>除脂肪体重（筋肉など）</h3></div><div class="card">${lineChart(lean90, { avgLine: movingAverage(lean90), unit: 'kg' })}<p class="tiny muted">体重が同じでも、ここが増えていれば体は引き締まっています。</p></div>` : ''}`;
}

function weeklyComment(mealDays, avgKcal, avgTarget, avgProtein, profile, workouts, wChange) {
  if (!mealDays) return '<p class="small muted">食事を記録すると、今週のまとめが出ます。</p>';
  const notes = [];
  if (avgProtein != null && avgProtein < profile.proteinTargetG) notes.push(`たんぱく質が平均${int(profile.proteinTargetG - avgProtein)}g足りていません。主菜か卵・ヨーグルトを1品足しましょう。`);
  if (avgKcal != null && avgTarget != null && avgKcal > avgTarget * 1.1) notes.push('カロリーが目標より多めです。夜の主食を少し減らしましょう。');
  if (avgKcal != null && avgTarget != null && avgKcal < avgTarget * 0.8) notes.push('カロリーが少なすぎます。食べなさすぎは筋肉が落ちる原因です。');
  if (workouts < profile.weeklyWorkoutGoal) notes.push(`筋トレはあと${profile.weeklyWorkoutGoal - workouts}回で今週の目標です。`);
  if (wChange != null && Math.abs(wChange) > 0.7) notes.push(`体重の7日平均が${signed(wChange)}kg動いています。むくみや食べた量の影響もあるので、もう1週様子を見ましょう。`);
  if (!notes.length) notes.push('いい流れです。このまま続けましょう。');
  return `<ul class="notes">${notes.map((n) => `<li>${esc(n)}</li>`).join('')}</ul>`;
}

// ---------------------------------------------------------------- 設定

export function settingsView() {
  const p = db.profile;
  const myFoods = [...db.myFoods].sort((a, b) => (b.lastUsedAt || 0) - (a.lastUsedAt || 0));
  const field = (label, key, value, unit, attrs = '') => `
    <label class="field"><span>${label}</span>
      <span class="input-unit"><input type="number" ${attrs} data-input="profile" data-key="${key}" value="${value}"><i>${unit}</i></span>
    </label>`;
  return `
    <div class="day-title">設定</div>
    <div class="section-head"><h3>あなたについて</h3></div>
    <div class="card form-grid">
      ${field('身長', 'heightCm', p.heightCm, 'cm', 'inputmode="decimal" step="0.1" min="100" max="230"')}
      ${field('生まれた年', 'birthYear', p.birthYear, '年', 'inputmode="numeric" min="1920" max="2020"')}
      <div class="field span2"><span>性別（基礎代謝の計算に使います）</span>
        <span class="seg">
          <button class="${p.sex === 'male' ? 'on' : ''}" data-act="setSex" data-v="male">男性</button>
          <button class="${p.sex === 'female' ? 'on' : ''}" data-act="setSex" data-v="female">女性</button>
        </span>
      </div>
    </div>
    <div class="section-head"><h3>目標</h3></div>
    <div class="card form-grid">
      ${field('歩数', 'stepGoal', p.stepGoal, '歩/日', 'inputmode="numeric" step="500" min="1000" max="30000"')}
      ${field('筋トレ', 'weeklyWorkoutGoal', p.weeklyWorkoutGoal, '回/週', 'inputmode="numeric" min="0" max="7"')}
      ${field('たんぱく質', 'proteinTargetG', p.proteinTargetG, 'g以上', 'inputmode="numeric" min="30" max="250"')}
      ${field('脂質', 'fatTargetG', p.fatTargetG, 'g', 'inputmode="numeric" min="15" max="150"')}
      <div class="field span2"><span>体づくりの方針</span>
        <span class="seg four">
          ${[['auto', '自動'], ['cut', '減量'], ['recomp', 'リコンプ'], ['bulk', '増量']]
            .map(([v, l]) => `<button class="${(p.phase || 'auto') === v ? 'on' : ''}" data-act="setPhase" data-v="${v}">${l}</button>`)
            .join('')}
        </span>
      </div>
      <p class="tiny muted span2">自動：体脂肪率で決めます（男性 20%以上・女性 30%以上で減量、男性 15%未満・女性 24%未満で増量、その間はリコンプ＝脂肪を落としながら筋肉をつける）。カロリーの目標は、ふだんの消費 × 減量85%・リコンプ95%・増量107.5%です。たんぱく質の目安は体重×1.2〜1.6gです。</p>
    </div>

    <div class="section-head"><h3>マイ食品</h3><button class="link" data-act="newMyFood">＋ 登録</button></div>
    <div class="card list">
      ${
        myFoods.length
          ? myFoods
              .map(
                (f) => `
        <div class="row">
          <span class="row-main">${f.components ? '🍱 ' : ''}${esc(f.name)}<span class="sub">${esc(f.servingLabel || '1食分')}・${int(f.kcal)}kcal・${pfcLine(f)}</span></span>
          <button class="link danger small" data-act="deleteMyFood" data-id="${f.id}">削除</button>
        </div>`,
              )
              .join('')
          : '<div class="row muted small">よく食べるもの（プロテイン、いつものお弁当など）を登録しておくと、すぐ追加できます。</div>'
      }
    </div>

    <div class="section-head"><h3>データ</h3></div>
    <div class="card">
      <p class="small">記録は<b>このスマホのブラウザの中だけ</b>に保存されています。どこにも送られず、家族同士でも見えません。</p>
      <p class="small muted">ブラウザのデータを消したり、機種変更したりすると記録も消えます。月に1回くらいバックアップを書き出しておくと安心です。</p>
      <div class="btns">
        <button class="btn" data-act="exportBackup">バックアップを書き出す</button>
        <label class="btn">バックアップを読み込む<input type="file" accept="application/json,.json" data-input="importBackup" hidden></label>
        <button class="btn" data-act="exportCSV">表計算用（CSV）に書き出す</button>
      </div>
      ${db.lastBackupAt ? `<p class="tiny muted">前回の書き出し：${new Date(db.lastBackupAt).toLocaleDateString('ja-JP')}</p>` : ''}
    </div>

    <div class="section-head"><h3>ホーム画面に追加</h3></div>
    <div class="card small">
      <p><b>iPhone（Safari）</b>：下の共有ボタン（□に↑）→「ホーム画面に追加」</p>
      <p><b>Android（Chrome）</b>：右上の︙ →「ホーム画面に追加」</p>
      <p class="muted">ホーム画面から開くとアプリのように全画面で使え、記録も消えにくくなります。</p>
    </div>

    <div class="card">
      <button class="btn danger wide" data-act="resetAll">すべての記録を消す</button>
    </div>
    <p class="tiny muted center">カラダログ Web版</p>`;
}

// ---------------------------------------------------------------- 最初の設定

export function setupView(draft) {
  const d = draft;
  return `
    <div class="setup">
      <img src="icons/icon-192.png" class="setup-icon" alt="">
      <h1>カラダログへようこそ</h1>
      <p class="muted">体重・食事・筋トレを記録して、毎日の点数と「明日やること」を出すアプリです。最初に、あなたのことを教えてください。</p>
      <div class="card form-grid">
        <label class="field"><span>身長</span><span class="input-unit"><input type="number" inputmode="decimal" step="0.1" data-input="setup" data-key="heightCm" value="${d.heightCm ?? ''}" placeholder="160"><i>cm</i></span></label>
        <label class="field"><span>生まれた年</span><span class="input-unit"><input type="number" inputmode="numeric" data-input="setup" data-key="birthYear" value="${d.birthYear ?? ''}" placeholder="1970"><i>年</i></span></label>
        <div class="field span2"><span>性別</span>
          <span class="seg">
            <button class="${d.sex === 'male' ? 'on' : ''}" data-act="setupSex" data-v="male">男性</button>
            <button class="${d.sex === 'female' ? 'on' : ''}" data-act="setupSex" data-v="female">女性</button>
          </span>
        </div>
        <label class="field"><span>今の体重</span><span class="input-unit"><input type="number" inputmode="decimal" step="0.1" data-input="setup" data-key="weightKg" value="${d.weightKg ?? ''}" placeholder="60.0"><i>kg</i></span></label>
        <label class="field"><span>体脂肪率 <small>（分かれば）</small></span><span class="input-unit"><input type="number" inputmode="decimal" step="0.1" data-input="setup" data-key="bodyFatPercent" value="${d.bodyFatPercent ?? ''}" placeholder="—"><i>%</i></span></label>
        <label class="field"><span>歩数の目標</span><span class="input-unit"><input type="number" inputmode="numeric" step="500" data-input="setup" data-key="stepGoal" value="${d.stepGoal}"><i>歩/日</i></span></label>
        <label class="field"><span>筋トレの目標</span><span class="input-unit"><input type="number" inputmode="numeric" data-input="setup" data-key="weeklyWorkoutGoal" value="${d.weeklyWorkoutGoal}"><i>回/週</i></span></label>
      </div>
      <p class="error" id="setupError"></p>
      <button class="btn primary wide" data-act="finishSetup">はじめる</button>
      <p class="tiny muted">あとから「設定」でいつでも変えられます。記録はこのスマホの中だけに保存され、どこにも送られません。</p>
      <p class="tiny center"><label class="link">バックアップから戻す<input type="file" accept="application/json,.json" data-input="importBackup" hidden></label></p>
    </div>`;
}
