// 計算まわり。iPhone版（BodyMath / DayTargets / DayEvaluation / AdviceGenerator）と同じ考え方。
import { db } from './store.js';
import { addDays, daysBetween, weekStart, sumN, int, clamp01, amount as amountText, factorText, scaleN, num } from './util.js';
import { MEALS, mealLabel, partLabel } from './presets.js';

// ---------------------------------------------------------------- 体の計算

export function age(profile, day) {
  return Number(day.slice(0, 4)) - profile.birthYear;
}

/** 基礎代謝（Mifflin-St Jeor式） */
export function bmr(weightKg, profile, day) {
  return 10 * weightKg + 6.25 * profile.heightCm - 5 * age(profile, day) + (profile.sex === 'female' ? -161 : 5);
}
export const walkingCalories = (steps, w) => steps * w * 0.0005;
export const workoutCalories = (minutes, w) => minutes * w * 0.06;
export const estimatedExpenditure = (b, steps, w, minutes = 0) => b * 1.15 + walkingCalories(steps, w) + workoutCalories(minutes, w);

/** 日付順の [{day, value}] */
export function series(field) {
  return Object.keys(db.metrics)
    .sort()
    .map((day) => {
      const m = db.metrics[day];
      let value = m[field];
      if (field === 'leanMassKg') value = m.weightKg != null && m.bodyFatPercent != null ? m.weightKg * (1 - m.bodyFatPercent / 100) : null;
      return { day, value };
    })
    .filter((p) => p.value != null);
}

/** day を含む直近 window 日の平均（値がない日は除く） */
export function average(points, day, window = 7) {
  const start = addDays(day, -(window - 1));
  const values = points.filter((p) => p.day >= start && p.day <= day).map((p) => p.value);
  return values.length ? values.reduce((a, b) => a + b, 0) / values.length : null;
}
export function weeklyChange(points, day) {
  const now = average(points, day);
  const before = average(points, addDays(day, -7));
  return now != null && before != null ? now - before : null;
}
export function movingAverage(points, window = 7) {
  return points.map((p) => ({ day: p.day, value: average(points, p.day, window) }));
}
export function latestBefore(points, day) {
  for (let i = points.length - 1; i >= 0; i--) if (points[i].day < day) return points[i];
  return null;
}
/** その日の目標や消費の計算に使う体重（7日平均、なければ直近の値） */
export function weightFor(day) {
  const w = series('weightKg');
  const avg = average(w, day);
  if (avg != null) return avg;
  const last = [...w].reverse().find((p) => p.day <= day);
  return last ? last.value : null;
}

// ---------------------------------------------------------------- 目標

export const PHASES = {
  cut: { label: '減脂期', factor: 0.85, factorText: 'の85%' },
  recomp: { label: 'リコンプ期', factor: 0.95, factorText: 'の95%' },
  bulk: { label: '増量期', factor: 1.075, factorText: 'の107.5%' },
};
/** 体脂肪率から決める。設定で固定もできる */
export function phaseFor(profile, bodyFat) {
  if (profile.phase && profile.phase !== 'auto') return profile.phase;
  if (bodyFat == null) return 'recomp';
  const cutLine = profile.sex === 'female' ? 30 : 20;
  const bulkLine = profile.sex === 'female' ? 24 : 15;
  return bodyFat >= cutLine ? 'cut' : bodyFat >= bulkLine ? 'recomp' : 'bulk';
}

export function workoutMinutesByDay() {
  const result = {};
  for (const w of db.workouts) result[w.day] = (result[w.day] || 0) + w.minutes;
  return result;
}

/** その日の摂取カロリーとPFCの目安。体重が一度も記録されていなければ null */
export function targetsFor(day, profile, minutesByDay = workoutMinutesByDay()) {
  const weight = weightFor(day);
  if (weight == null) return null;
  const bodyFat = average(series('bodyFatPercent'), day);
  const b = bmr(weight, profile, day);

  // 前日までの14日間で、歩数の記録がある日の消費の平均
  const daily = [];
  let workoutTotal = 0;
  for (let i = 1; i <= 14; i++) {
    const d = addDays(day, -i);
    workoutTotal += minutesByDay[d] || 0;
    const steps = db.metrics[d] && db.metrics[d].steps;
    if (steps != null) daily.push(estimatedExpenditure(b, steps, weight, minutesByDay[d] || 0));
  }
  const expenditure = daily.length
    ? daily.reduce((a, c) => a + c, 0) / daily.length
    : estimatedExpenditure(b, profile.stepGoal, weight, Math.floor(workoutTotal / 14));

  const phase = phaseFor(profile, bodyFat);
  const kcal = Math.round((expenditure * PHASES[phase].factor) / 10) * 10;
  const protein = profile.proteinTargetG;
  const fat = profile.fatTargetG;
  return {
    phase, expenditure, kcal, usedSteps: daily.length > 0,
    proteinMin: protein, fat,
    fatMin: Math.round(fat * 0.85), fatMax: Math.round(fat * 1.15),
    carbs: Math.max((kcal - protein * 4 - fat * 9) / 4, 0),
  };
}

/** 目標に対する判定（バーの色と「あと◯g」に使う） */
export function intakeChecks(total, t) {
  return [
    { key: 'kcal', label: 'カロリー', unit: 'kcal', value: total.kcal, target: t.kcal, lower: t.kcal * 0.9, upper: t.kcal * 1.1, color: 'var(--good)' },
    { key: 'protein', label: 'たんぱく質', unit: 'g', value: total.protein, target: t.proteinMin, lower: t.proteinMin, upper: null, color: 'var(--protein)', note: `目標${int(t.proteinMin)}g以上` },
    { key: 'fat', label: '脂質', unit: 'g', value: total.fat, target: t.fat, lower: t.fatMin, upper: t.fatMax, color: 'var(--fat)', note: `目安${int(t.fatMin)}〜${int(t.fatMax)}g` },
    { key: 'carbs', label: '炭水化物', unit: 'g', value: total.carbs, target: t.carbs, lower: t.carbs * 0.8, upper: t.carbs * 1.2, color: 'var(--carbs)', note: `目安${int(t.carbs)}g（±20%）` },
  ];
}

// ---------------------------------------------------------------- 日次評価

export const SCORE_ITEMS = {
  protein: { label: 'たんぱく質', max: 30 },
  kcal: { label: 'カロリー', max: 25 },
  workout: { label: '筋トレ', max: 20 },
  steps: { label: '歩数', max: 15 },
  logging: { label: '記録', max: 10 },
  sleep: { label: '睡眠', max: 10 },
};

export const workoutLabel = (w) => w.parts.map(partLabel).join('・');
export const exerciseText = (e, kinds) => {
  const k = kinds[e.kind];
  return k.usesSets ? `${e.name} ${e.amount}${k.unit}×${e.sets}` : `${e.name} ${e.amount}${k.unit}`;
};

function workoutDays() {
  return [...new Set(db.workouts.map((w) => w.day))].sort();
}
export function workoutCountInWeek(day) {
  const start = weekStart(day);
  return workoutDays().filter((d) => d >= start && d <= day).length;
}
function daysSinceLastWorkout(day) {
  const before = workoutDays().filter((d) => d < day);
  return before.length ? daysBetween(before[before.length - 1], day) : null;
}
export function allowedRestDays(profile) {
  return Math.max(1, Math.ceil(7 / Math.max(profile.weeklyWorkoutGoal, 1)) - 1);
}

function proteinShortStreak(day, profile, minutes) {
  let streak = 0;
  let current = day;
  for (;;) {
    const foods = db.foods.filter((f) => f.day === current);
    if (!foods.length) break;
    const t = targetsFor(current, profile, minutes);
    if (!t || sumN(foods).protein >= t.proteinMin) break;
    streak++;
    current = addDays(current, -1);
  }
  return streak;
}

/** 1日の評価。保存せず毎回計算するので、あとから記録を足しても反映される */
export function evaluate(day, profile, minutes = workoutMinutesByDay()) {
  const foods = db.foods.filter((f) => f.day === day);
  const workouts = db.workouts.filter((w) => w.day === day);
  const m = db.metrics[day] || {};
  const t = targetsFor(day, profile, minutes);
  const intake = sumN(foods);
  const hasMeals = foods.length > 0;
  const logged = new Set(foods.map((f) => f.meal));
  const missingMeals = ['breakfast', 'lunch', 'dinner'].filter((id) => !logged.has(id));
  const workoutMinutes = workouts.reduce((a, w) => a + w.minutes, 0);
  const scores = [];
  const flags = [];
  const add = (item, points, summary) => scores.push({ item, points, summary, max: SCORE_ITEMS[item].max });

  if (t) {
    if (hasMeals) {
      add('protein', 30 * Math.min(1, intake.protein / t.proteinMin), `${int(intake.protein)}g / 目標${int(t.proteinMin)}g以上`);
      const deviation = Math.abs(intake.kcal - t.kcal) / t.kcal;
      add('kcal', 25 * clamp01((0.4 - deviation) / 0.3), `${int(intake.kcal)}kcal / 目標${int(t.kcal)}kcal`);
      if (intake.protein < t.proteinMin * 0.8) flags.push({ type: 'proteinLow', p: 1, intake: intake.protein, target: t.proteinMin, streak: proteinShortStreak(day, profile, minutes) });
      if (intake.kcal > t.kcal * 1.1) flags.push({ type: 'kcalOver', p: 3, intake: intake.kcal, target: t.kcal });
      else if (intake.kcal < t.kcal * 0.75 && !missingMeals.length) flags.push({ type: 'kcalUnder', p: 4, intake: intake.kcal, target: t.kcal });
      if (intake.kcal > 0) {
        const fatPercent = (intake.fat * 9) / intake.kcal * 100;
        if (fatPercent > 30) flags.push({ type: 'fatHigh', p: 5, percent: fatPercent });
      }
    } else {
      add('protein', 0, '食事の記録なし');
      add('kcal', 0, '食事の記録なし');
    }
  }
  if (!hasMeals) flags.push({ type: 'noMeals', p: 0 });

  const goal = profile.weeklyWorkoutGoal;
  const weekCount = workoutCountInWeek(day);
  const since = daysSinceLastWorkout(day);
  if (workouts.length) add('workout', 20, `${workouts.map(workoutLabel).join('・')} ${workoutMinutes}分`);
  else if (since != null && since <= allowedRestDays(profile)) add('workout', 20, `休養日（前回から${since}日）`);
  else if (weekCount >= goal) add('workout', 20, `今週の目標（週${goal}回）を達成済み`);
  else add('workout', 0, since != null ? `前回から${since}日空いています` : 'まだ筋トレの記録がありません');
  if (!workouts.length && weekCount < goal && (since == null || since >= allowedRestDays(profile))) {
    flags.push({ type: 'workoutGap', p: 2, since, weekCount, goal });
  }

  const stepGoal = profile.stepGoal;
  if (m.steps != null) {
    add('steps', 15 * Math.min(1, m.steps / Math.max(stepGoal, 1)), `${int(m.steps)}歩 / 目標${int(stepGoal)}歩`);
    if (m.steps < stepGoal * 0.7) flags.push({ type: 'stepsLow', p: 6, steps: m.steps, goal: stepGoal });
  } else {
    add('steps', 0, '歩数の記録なし');
  }

  const weightMissing = m.weightKg == null;
  const recorded = 3 - missingMeals.length + (weightMissing ? 0 : 1);
  const missingLabels = missingMeals.map(mealLabel).concat(weightMissing ? ['体重'] : []);
  add('logging', 2.5 * recorded, missingLabels.length ? '未記録：' + missingLabels.join('・') : '3食と体重を記録');
  if (hasMeals && missingLabels.length) flags.push({ type: 'missingRecords', p: 8, meals: missingMeals, weight: weightMissing });

  if (m.sleepMinutes > 0) {
    add('sleep', 10 * clamp01((m.sleepMinutes / 60 - 4) / 3), `${Math.floor(m.sleepMinutes / 60)}時間${m.sleepMinutes % 60}分`);
    if (m.sleepMinutes < 360) flags.push({ type: 'sleepShort', p: 7, minutes: m.sleepMinutes });
  }

  let energy = null;
  const weight = weightFor(day);
  if (t && weight != null) {
    const b = bmr(weight, profile, day);
    const steps = m.steps || 0;
    const e = {
      intake: intake.kcal, bmr: b, living: b * 0.15,
      walking: walkingCalories(steps, weight), workout: workoutCalories(workoutMinutes, weight),
      steps, workoutMinutes, weight, planned: t.expenditure, plannedBalance: t.kcal - t.expenditure,
    };
    e.expenditure = e.bmr + e.living + e.walking + e.workout;
    e.balance = e.intake - e.expenditure;
    energy = e;
  }

  const maxPoints = scores.reduce((a, s) => a + s.max, 0);
  const total = maxPoints ? Math.round((scores.reduce((a, s) => a + s.points, 0) / maxPoints) * 100) : 0;
  return {
    day, targets: t, intake, scores, total,
    flags: flags.sort((a, b) => a.p - b.p),
    hasRecords: hasMeals || workouts.length > 0,
    missingMeals, weightMissing, steps: m.steps, workoutMinutes, energy,
    needsWorkout: flags.some((f) => f.type === 'workoutGap'),
  };
}

export function scoreColor(score) {
  if (score == null) return 'var(--track)';
  if (score >= 80) return 'var(--good)';
  if (score >= 60) return 'var(--fair)';
  if (score >= 40) return 'var(--caution)';
  return 'var(--bad)';
}

// ---------------------------------------------------------------- アドバイス

export function adviceFor(evaluation, limit = 3) {
  const items = evaluation.flags.map(adviceText);
  if (!items.length) return [{ icon: '👍', title: '同じ流れを続ける', reason: '大きな課題はありませんでした。同じ食べ方・動き方で大丈夫です。' }];
  return items.slice(0, limit);
}

function adviceText(f) {
  switch (f.type) {
    case 'noMeals':
      return { icon: '📝', title: '食事を1食でも記録する', reason: '食事の記録がないと、たんぱく質とカロリーを評価できません。「ざっくり」なら数タップで入れられます。' };
    case 'proteinLow': {
      const shortage = f.target - f.intake;
      let reason = `たんぱく質が${int(f.intake)}g（目標${int(f.target)}g以上）で${int(shortage)}g足りませんでした。`;
      if (f.streak >= 3) reason += `${f.streak}日続けて不足しています。`;
      reason += '筋肉をつけるのに一番大事な項目です。';
      return { icon: '🍳', title: shortage >= 30 ? '主菜を手のひら1枚分増やす（+P22g）' : '朝食に卵2個かギリシャヨーグルトを足す（+P15g）', reason };
    }
    case 'workoutGap':
      if (f.since == null) return { icon: '💪', title: '全身15分から始める（スクワット・腕立て・プランク）', reason: `まだ筋トレの記録がありません。まずは週${f.goal}回が目標です。` };
      return { icon: '💪', title: '全身20分（スクワット・腕立て・ローイング）', reason: `前回の筋トレから${f.since}日空いています（今週 ${f.weekCount}/${f.goal}回）。` };
    case 'kcalOver': {
      const over = f.intake - f.target;
      return { icon: '🔥', title: over > 300 ? '間食をやめて、夜の主食を半分にする（−250kcal前後）' : '夜の主食を半分にする（−120kcal）', reason: `摂取${int(f.intake)}kcal（目標${int(f.target)}kcal）で${int(over)}kcalオーバーでした。` };
    }
    case 'kcalUnder':
      return { icon: '🍚', title: '主食を茶碗1杯足す（+240kcal）', reason: `摂取${int(f.intake)}kcal（目標${int(f.target)}kcal）でした。食べなさすぎると筋肉も落ちやすくなります。` };
    case 'fatHigh':
      return { icon: '💧', title: '昼を揚げ物以外にする／ドレッシングを半分にする', reason: `脂質がカロリーの${int(f.percent)}%でした（目安20〜30%）。` };
    case 'stepsLow':
      return { icon: '🚶', title: '一駅分歩く／昼休みに10分歩く（+1,500歩）', reason: `歩数が${int(f.steps)}歩でした（目標${int(f.goal)}歩）。` };
    case 'sleepShort':
      return { icon: '🛏️', title: '今夜は30分早く布団に入る', reason: `睡眠が${Math.floor(f.minutes / 60)}時間${f.minutes % 60}分でした。寝不足は食欲と筋肉の回復に響きます。` };
    case 'missingRecords': {
      const missing = f.meals.map(mealLabel).concat(f.weight ? ['体重'] : []);
      return { icon: '✅', title: f.meals.length ? '食べたらその場で記録する' : '朝、トイレの後に体重計に乗る', reason: `記録がなかったもの：${missing.join('・')}。食事はあとからでも「記録」タブで入れられます。` };
    }
  }
}

/** 今日の「まだ残っていること」 */
export function remainingFor(evaluation, profile) {
  const items = [];
  const t = evaluation.targets;
  const i = evaluation.intake;
  if (t) {
    if (i.protein < t.proteinMin) items.push({ icon: '🍳', title: `たんぱく質 あと${int(t.proteinMin - i.protein)}g`, detail: `主菜なら手のひら${Math.max(1, Math.round((t.proteinMin - i.protein) / 22))}枚分。${int(i.protein)}g / 目標${int(t.proteinMin)}g` });
    if (i.kcal < t.kcal * 0.9) items.push({ icon: '🔥', title: `あと${int(t.kcal - i.kcal)}kcal`, detail: `目標${int(t.kcal)}kcalまで。食べなさすぎも筋肉が落ちる原因です。` });
    else if (i.kcal > t.kcal * 1.1) items.push({ icon: '🔥', title: `${int(i.kcal - t.kcal)}kcal多め`, detail: evaluation.energy ? `歩いて消すなら約${int(Math.ceil((i.kcal - t.kcal) / walkingCalories(1, evaluation.energy.weight) / 100) * 100)}歩。` : '明日の夜の主食を少し減らしましょう。' });
  }
  if (evaluation.needsWorkout) items.push({ icon: '💪', title: '筋トレ（今日はやる日）', detail: '全身20分（スクワット・腕立て・ローイング）が目安です。' });
  const steps = evaluation.steps;
  if (steps == null) items.push({ icon: '🚶', title: '歩数を入れる', detail: '夜にiPhoneの「ヘルスケア」や歩数計を見て、記録タブに入れましょう。' });
  else if (steps < profile.stepGoal) items.push({ icon: '🚶', title: `歩数 あと${int(profile.stepGoal - steps)}歩`, detail: `${int(steps)}歩 / 目標${int(profile.stepGoal)}歩` });
  if (evaluation.missingMeals.length) items.push({ icon: '📝', title: `記録：${evaluation.missingMeals.map(mealLabel).join('・')}`, detail: '食べたらその場で記録すると、点数とアドバイスが正確になります。' });
  if (evaluation.weightMissing) items.push({ icon: '⚖️', title: '体重を測る', detail: '朝、トイレのあとに測ると毎日比べやすくなります。' });
  return items;
}

// ---------------------------------------------------------------- 食品

export function unitText(unit, value) {
  return unit.label.replace('{n}', amountText(value));
}
export const unitStep = (unit) => (unit.g < 15 ? 1 : 0.5);
export const GRAM = { label: '{n}g', g: 1 };
export const allUnits = (food) => food.units.concat([GRAM]);
export function catalogNutrition(food, grams) {
  return scaleN({ kcal: food.k, protein: food.p, fat: food.f, carbs: food.c }, grams / 100);
}
export function catalogDraft(food, unit, value) {
  const grams = unit.g * value;
  const name = unit === GRAM || unit.label === GRAM.label
    ? `${food.name} ${unitText(unit, value)}`
    : `${food.name} ${unitText(unit, value)}（${amountText(Math.round(grams * 10) / 10)}g）`;
  return { name, servings: value, n: catalogNutrition(food, grams), source: 'catalog' };
}

/** まとめて1品にする（中身がまとめた品なら開いておく） */
export function groupDraft(name, items) {
  const flat = items.flatMap((item) => (item.components && item.components.length ? item.components.map((c) => scaleDraft(c, item.servings ?? 1)) : [item]));
  return { name, servings: 1, n: sumN(items.map((i) => i.n)), source: 'group', components: flat };
}
export function scaleDraft(d, factor) {
  if (factor === 1) return d;
  const out = { ...d, servings: (d.servings ?? 1) * factor, n: scaleN(d.n, factor) };
  if (factor < 1 || Math.round(factor) !== factor) out.name = `${d.name}（×${factorText(factor)}）`;
  return out;
}
export const componentsText = (components) => (components && components.length ? components.map((c) => c.name).join('・') : null);

export { MEALS, num };
