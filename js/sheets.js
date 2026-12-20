// 下から出てくる入力シート（食事の追加・ざっくり・手のひら・マイ食品・まとめ・筋トレ・食事の操作）
import { db, save, addFood, foodsOn, foodDraft, removeFood } from './store.js';
import { CATALOG, CATEGORIES } from './catalog.js';
import { HAND_PORTIONS, QUICK_PRESETS, QUICK_RATIO, MEALS, mealLabel, BODY_PARTS, EXERCISES, EXERCISE_KINDS, partLabel, SOURCE_LABELS } from './presets.js';
import { esc, int, num, normalize, uid, sumN, scaleN, today, amount as amountText } from './util.js';
import { allUnits, unitStep, unitText, catalogDraft, catalogNutrition, groupDraft, scaleDraft, componentsText, GRAM } from './logic.js';
import { state, actions, inputs, render, toast, openSheet, closeSheet, sheetFrame, stepper, stepAmount, splitButtons, pfcLine } from './core.js';

const MODES = [
  ['catalog', '食品'],
  ['quick', 'ざっくり'],
  ['hand', '手のひら'],
  ['myFood', 'マイ食品'],
];

export function mealForNow() {
  const h = new Date().getHours();
  return h < 11 ? 'breakfast' : h < 15 ? 'lunch' : h < 17 ? 'snack' : 'dinner';
}

export function renderSheet() {
  const s = state.sheet;
  if (!s) return '';
  switch (s.type) {
    case 'addFood':
      return addFoodSheet(s);
    case 'item':
      return itemSheet(s);
    case 'workout':
      return workoutSheet(s);
    case 'myFoodForm':
      return sheetFrame('マイ食品を登録', myFoodForm(s), { back: s.returnTo ? 'myFoodFormBack' : null });
    default:
      return '';
  }
}

// ================================================================ 食事を追加

export function openAddFood(meal, mode) {
  openSheet({
    type: 'addFood', day: state.day, meal,
    mode: mode || db.settings.addMode || 'catalog',
    basket: null, groupName: 'お弁当', groupSave: false,
    query: '', cat: 'all', picked: null,
    quick: { name: '', kcal: '', protein: '', fat: '', carbs: '', base: null, size: 1 },
    hand: {}, myPicked: null, added: 0,
  });
}

/** 1品を追加する。まとめている途中なら、かごに入れる */
function addDraft(s, draft) {
  if (s.basket) {
    s.basket.push(draft);
    toast(`かごに入れました：${draft.name}`);
  } else {
    addFood(s.day, s.meal, draft);
    save();
    s.added++;
    toast(`${mealLabel(s.meal)}に追加しました`);
  }
}

function addFoodSheet(s) {
  const mealChips = MEALS.map((m) => `<button class="chip ${s.meal === m.id ? 'on' : ''}" data-act="sheetMeal" data-v="${m.id}">${m.label}</button>`).join('');
  const current = foodsOn(s.day).filter((f) => f.meal === s.meal);
  const modeTabs = MODES.map(([id, label]) => `<button class="${s.mode === id ? 'on' : ''}" data-act="sheetMode" data-v="${id}">${label}</button>`).join('');

  let body;
  if (s.mode === 'catalog') body = s.picked ? catalogAmount(s) : catalogList(s);
  else if (s.mode === 'quick') body = quickForm(s);
  else if (s.mode === 'hand') body = handForm(s);
  else body = s.myPicked ? myFoodAmount(s) : myFoodList(s);

  const basket = s.basket
    ? `
    <div class="basket">
      <div class="basket-head"><b>🍱 まとめて1品にする</b><button class="link small" data-act="basketCancel">やめる</button></div>
      <label class="field"><span>名前</span><input type="text" data-input="groupName" value="${esc(s.groupName)}" placeholder="お弁当"></label>
      <div class="basket-items">${
        s.basket.length
          ? s.basket.map((d, i) => `<span class="bchip">${esc(d.name)} <button data-act="basketRemove" data-i="${i}" aria-label="外す">×</button></span>`).join('')
          : '<span class="muted small">下から中身を選んでください（ご飯、唐揚げ、サラダ…）</span>'
      }</div>
      ${current.length && !s.basketPulled ? `<button class="link small" data-act="basketPull">この${mealLabel(s.meal)}に入っている${current.length}品もまとめる</button>` : ''}
      <div class="basket-foot">
        <span class="small">合計 <b>${int(sumN(s.basket.map((d) => d.n)).kcal)}</b>kcal・${pfcLine(sumN(s.basket.map((d) => d.n)))}</span>
        <label class="check"><input type="checkbox" data-input="groupSave" ${s.groupSave ? 'checked' : ''}> マイ食品にも</label>
        <button class="btn primary small" data-act="basketFinish" ${s.basket.length ? '' : 'disabled'}>1品で追加</button>
      </div>
    </div>`
    : `<button class="link small group-start" data-act="basketStart">🍱 まとめて1品にする（お弁当など）</button>`;

  const status = current.length ? `<div class="tiny muted">この${mealLabel(s.meal)}：${current.length}品・${int(sumN(current).kcal)}kcal</div>` : '';
  return sheetFrame(
    `${mealLabel(s.meal)}に追加`,
    `
    <div class="chips">${mealChips}</div>
    ${status}
    ${basket}
    <div class="seg four mode">${modeTabs}</div>
    <div id="modeBody">${body}</div>`,
    { right: `<button class="link" data-act="closeSheet">${s.added ? '完了' : '閉じる'}</button>` },
  );
}

actions.sheetMeal = (el) => {
  state.sheet.meal = el.dataset.v;
  render();
};
actions.sheetMode = (el) => {
  const s = state.sheet;
  s.mode = el.dataset.v;
  s.picked = null;
  s.myPicked = null;
  db.settings.addMode = s.mode;
  save();
  render();
};

// ---- まとめ（かご） ----
actions.basketStart = () => {
  state.sheet.basket = [];
  render();
};
actions.basketRemove = (el) => {
  state.sheet.basket.splice(Number(el.dataset.i), 1);
  render();
};
actions.basketPull = () => {
  const s = state.sheet;
  const current = foodsOn(s.day).filter((f) => f.meal === s.meal);
  for (const f of current) {
    s.basket.push(foodDraft(f));
    removeFood(f.id);
  }
  s.basketPulled = true;
  save();
  render();
};
actions.basketCancel = () => {
  const s = state.sheet;
  if (s.basket.length) {
    const keep = confirm(`かごの${s.basket.length}品をどうしますか？\n\nOK：ばらばらのまま追加する\nキャンセル：捨てる`);
    if (keep) {
      for (const d of s.basket) addFood(s.day, s.meal, d);
      save();
      s.added++;
    }
  }
  s.basket = null;
  render();
};
inputs.groupName = (el) => {
  state.sheet.groupName = el.value;
};
inputs.groupSave = (el) => {
  state.sheet.groupSave = el.checked;
};
actions.basketFinish = () => {
  const s = state.sheet;
  const name = (s.groupName || '').trim() || 'お弁当';
  const draft = groupDraft(name, s.basket);
  addFood(s.day, s.meal, draft);
  if (s.groupSave) {
    db.myFoods.push({
      id: uid(), name, servingLabel: `1食分（${draft.components.length}品）`,
      ...draft.n, components: draft.components, lastUsedAt: Date.now(),
    });
  }
  save();
  s.basket = null;
  s.added++;
  toast(`「${name}」を追加しました`);
  render();
};

// ---- 食品リスト ----

function catalogMatches(food, key) {
  return !key || normalize(food.name).includes(key) || normalize(food.reading).includes(key);
}

function catalogItems(s) {
  const key = normalize(s.query || '');
  let list = CATALOG.filter((f) => catalogMatches(f, key));
  if (!key && s.cat !== 'all' && s.cat !== 'recent') list = list.filter((f) => f.cat === s.cat);
  if (!key && s.cat === 'recent') {
    list = Object.entries(db.catalogHistory)
      .sort((a, b) => b[1].usedAt - a[1].usedAt)
      .map(([id]) => CATALOG.find((f) => f.id === id))
      .filter(Boolean);
  }
  return list;
}

function catalogRows(s) {
  const list = catalogItems(s);
  if (!list.length) {
    return `<div class="empty small">「${esc(s.query)}」は見つかりませんでした。<br><button class="link" data-act="toQuick">ざっくり入力で入れる</button></div>`;
  }
  return list
    .slice(0, 120)
    .map((f) => {
      const u = f.units[0];
      const n = catalogNutrition(f, u.g);
      return `
      <button class="row food" data-act="pickFood" data-id="${f.id}">
        <span class="row-main">${esc(f.name)}<span class="sub">${esc(unitText(u, 1))} ${int(n.kcal)}kcal・${pfcLine(n)}</span></span>
        <span class="chev">›</span>
      </button>`;
    })
    .join('');
}

function catalogList(s) {
  const hasRecent = Object.keys(db.catalogHistory).length > 0;
  const cats = [['all', 'すべて'], ...(hasRecent ? [['recent', 'よく使う']] : []), ...CATEGORIES.map((c) => [c, c])];
  return `
    <input type="search" class="search" placeholder="食品をさがす（ごはん、たまご、ビール…）" data-input="catalogQuery" value="${esc(s.query)}" enterkeyhint="search">
    <div class="chips scroll">${cats.map(([v, l]) => `<button class="chip ${s.cat === v ? 'on' : ''}" data-act="catalogCat" data-v="${v}">${l}</button>`).join('')}</div>
    <div class="list" id="catalogRows">${catalogRows(s)}</div>`;
}

inputs.catalogQuery = (el) => {
  state.sheet.query = el.value;
  document.getElementById('catalogRows').innerHTML = catalogRows(state.sheet);
};
actions.catalogCat = (el) => {
  state.sheet.cat = el.dataset.v;
  state.sheet.query = '';
  render();
};
actions.toQuick = () => {
  const s = state.sheet;
  s.mode = 'quick';
  s.quick.name = s.query;
  render();
};
actions.pickFood = (el) => {
  const s = state.sheet;
  const food = CATALOG.find((f) => f.id === el.dataset.id);
  const units = allUnits(food);
  const last = db.catalogHistory[food.id];
  let unitIndex = 0;
  let value = 1;
  if (last) {
    const i = units.findIndex((u) => u.label === last.unitLabel);
    if (i >= 0) {
      unitIndex = i;
      value = last.amount;
    }
  }
  if (units[unitIndex].label === GRAM.label && !last) value = 100;
  s.picked = { id: food.id, unitIndex, amount: value };
  render();
  document.querySelector('.sheet-body').scrollTop = 0;
};

function pickedInfo(s) {
  const food = CATALOG.find((f) => f.id === s.picked.id);
  const units = allUnits(food);
  const unit = units[s.picked.unitIndex];
  return { food, units, unit };
}

function catalogPreview(s) {
  const { food, unit } = pickedInfo(s);
  const grams = unit.g * s.picked.amount;
  const n = catalogNutrition(food, grams);
  return `
    <div class="preview">
      <div class="preview-kcal"><b>${int(n.kcal)}</b>kcal</div>
      <div class="pfc">
        <span class="p">P ${num(n.protein, 1)}g</span><span class="f">F ${num(n.fat, 1)}g</span><span class="c">C ${num(n.carbs, 1)}g</span>
      </div>
      <div class="tiny muted">${esc(unitText(unit, s.picked.amount))}${unit.label === GRAM.label ? '' : `（${amountText(Math.round(grams * 10) / 10)}g）`}</div>
    </div>`;
}

/** 「6枚切り{n}枚」→「枚」、「大さじ{n}」→「大さじ」 */
function counterWord(unit) {
  if (unit.label === GRAM.label) return 'g';
  const m = unit.label.match(/^(.*)\{n\}(.*)$/);
  return m ? (m[2] || m[1]).trim() : unit.label;
}

function catalogAmount(s) {
  const { food, units, unit } = pickedInfo(s);
  const isGram = unit.label === GRAM.label;
  const split = !isGram && unitStep(unit) !== 1;
  return `
    <button class="link small" data-act="unpickFood">‹ 一覧にもどる</button>
    <h3 class="food-name">${esc(food.name)}</h3>
    <p class="tiny muted">100gあたり ${int(food.k)}kcal・P${num(food.p, 1)} F${num(food.f, 1)} C${num(food.c, 1)}</p>
    <div class="chips">${units.map((u, i) => `<button class="chip ${i === s.picked.unitIndex ? 'on' : ''}" data-act="pickUnit" data-i="${i}">${u.label === GRAM.label ? 'g で入れる' : `${esc(unitText(u, 1))}（${amountText(u.g)}g）`}</button>`).join('')}</div>
    <div class="amount-row">
      <button class="step-btn big" data-act="foodAmount" data-d="-1">−</button>
      <input type="number" inputmode="decimal" step="any" class="amount-input" data-input="foodAmount" value="${Math.round(s.picked.amount * 1000) / 1000}">
      <span class="amount-unit">${esc(counterWord(unit))}</span>
      <button class="step-btn big" data-act="foodAmount" data-d="1">＋</button>
    </div>
    ${split ? `<div class="tiny muted">作った料理を分けたときなどに：</div>${splitButtons('foodSplit', s.picked.amount)}` : ''}
    <div id="catalogPreview">${catalogPreview(s)}</div>
    <button class="btn primary wide" data-act="addPicked">${s.basket ? 'かごに入れる' : '追加する'}</button>`;
}

actions.unpickFood = () => {
  state.sheet.picked = null;
  render();
};
actions.pickUnit = (el) => {
  const s = state.sheet;
  s.picked.unitIndex = Number(el.dataset.i);
  const { unit } = pickedInfo(s);
  s.picked.amount = unit.label === GRAM.label ? 100 : 1;
  render();
};
actions.foodAmount = (el) => {
  const s = state.sheet;
  const { unit } = pickedInfo(s);
  const isGram = unit.label === GRAM.label;
  const step = isGram ? 10 : unitStep(unit);
  s.picked.amount = stepAmount(s.picked.amount, step, Number(el.dataset.d), isGram ? 10 : step === 1 ? 1 : 0.2);
  render();
};
actions.foodSplit = (el) => {
  state.sheet.picked.amount = Number(el.dataset.v);
  render();
};
inputs.foodAmount = (el) => {
  const v = parseFloat(el.value);
  if (!(v > 0)) return;
  state.sheet.picked.amount = v;
  document.getElementById('catalogPreview').innerHTML = catalogPreview(state.sheet);
};
actions.addPicked = () => {
  const s = state.sheet;
  const { food, unit } = pickedInfo(s);
  if (!(s.picked.amount > 0)) return;
  addDraft(s, catalogDraft(food, unit, s.picked.amount));
  db.catalogHistory[food.id] = { unitLabel: unit.label, amount: s.picked.amount, usedAt: Date.now() };
  save();
  s.picked = null;
  s.query = '';
  render();
};

// ---- ざっくり ----

function quickForm(s) {
  const q = s.quick;
  return `
    <p class="small muted">外食やよく分からないものは、だいたいでOK。kcalだけでも入れられます。</p>
    <div class="chips wrap">${QUICK_PRESETS.map((p) => `<button class="chip ${q.base === p.name ? 'on' : ''}" data-act="quickPreset" data-v="${esc(p.name)}">${esc(p.name)}</button>`).join('')}</div>
    ${q.base ? `<div class="seg three">${[[0.8, '少なめ'], [1, 'ふつう'], [1.25, '多め']].map(([f, l]) => `<button class="${q.size === f ? 'on' : ''}" data-act="quickSize" data-v="${f}">${l}</button>`).join('')}</div>` : ''}
    <div class="form-grid">
      <label class="field span2"><span>名前</span><input type="text" data-input="quick" data-key="name" value="${esc(q.name)}" placeholder="例：日替わり定食"></label>
      <label class="field span2"><span>カロリー</span>
        <span class="input-unit"><input type="number" inputmode="numeric" data-input="quick" data-key="kcal" value="${q.kcal}" placeholder="例 700"><i>kcal</i></span>
      </label>
      <div class="span2 chips">${[-200, -100, 100, 200].map((d) => `<button class="chip" data-act="quickKcal" data-d="${d}">${d > 0 ? '+' : '−'}${Math.abs(d)}</button>`).join('')}</div>
      <label class="field"><span>たんぱく質 P</span><span class="input-unit"><input type="number" inputmode="decimal" data-input="quick" data-key="protein" value="${q.protein}" placeholder="空なら推定"><i>g</i></span></label>
      <label class="field"><span>脂質 F</span><span class="input-unit"><input type="number" inputmode="decimal" data-input="quick" data-key="fat" value="${q.fat}" placeholder="空なら推定"><i>g</i></span></label>
      <label class="field"><span>炭水化物 C</span><span class="input-unit"><input type="number" inputmode="decimal" data-input="quick" data-key="carbs" value="${q.carbs}" placeholder="空なら推定"><i>g</i></span></label>
    </div>
    <div id="quickPreview">${quickPreview(s)}</div>
    <button class="btn primary wide" data-act="quickAdd2">${s.basket ? 'かごに入れる' : '追加する'}</button>`;
}

function quickDraft(s) {
  const q = s.quick;
  const kcal = parseFloat(q.kcal);
  if (!(kcal > 0)) return null;
  const vals = ['protein', 'fat', 'carbs'].map((k) => (q[k] === '' || q[k] == null ? null : parseFloat(q[k])));
  const estimated = vals.every((v) => v == null || Number.isNaN(v));
  const n = estimated
    ? { kcal, protein: (kcal * QUICK_RATIO.protein) / 4, fat: (kcal * QUICK_RATIO.fat) / 9, carbs: (kcal * QUICK_RATIO.carbs) / 4 }
    : { kcal, protein: vals[0] || 0, fat: vals[1] || 0, carbs: vals[2] || 0 };
  const name = (q.name || '').trim() || 'ざっくり入力';
  return { name: estimated ? `${name}（PFC推定）` : name, servings: 1, n, source: 'quick', estimated };
}

function quickPreview(s) {
  const d = quickDraft(s);
  if (!d) return '<div class="preview muted small">カロリーを入れてください</div>';
  return `<div class="preview"><div class="preview-kcal"><b>${int(d.n.kcal)}</b>kcal</div><div class="pfc"><span class="p">P ${int(d.n.protein)}g</span><span class="f">F ${int(d.n.fat)}g</span><span class="c">C ${int(d.n.carbs)}g</span></div>${d.estimated ? '<div class="tiny muted">PFCは外食の平均的な割合（P15%・F30%・C55%）で推定</div>' : ''}</div>`;
}

actions.quickPreset = (el) => {
  const q = state.sheet.quick;
  const p = QUICK_PRESETS.find((x) => x.name === el.dataset.v);
  q.base = p.name;
  q.size = 1;
  q.name = p.name;
  applyQuickSize(q);
  render();
};
function applyQuickSize(q) {
  const p = QUICK_PRESETS.find((x) => x.name === q.base);
  if (!p) return;
  const n = scaleN(p.n, q.size);
  q.kcal = Math.round(n.kcal / 10) * 10;
  q.protein = Math.round(n.protein);
  q.fat = Math.round(n.fat);
  q.carbs = Math.round(n.carbs);
  q.name = q.size === 1 ? p.name : `${p.name}（${q.size < 1 ? '少なめ' : '多め'}）`;
}
actions.quickSize = (el) => {
  const q = state.sheet.quick;
  q.size = Number(el.dataset.v);
  applyQuickSize(q);
  render();
};
actions.quickKcal = (el) => {
  const q = state.sheet.quick;
  const old = parseFloat(q.kcal) || 0;
  const next = Math.max(0, old + Number(el.dataset.d));
  // PFCが入っていれば、カロリーの増減に合わせて同じ割合で動かす
  if (old > 0 && next > 0) {
    for (const k of ['protein', 'fat', 'carbs']) if (q[k] !== '' && q[k] != null) q[k] = Math.round((parseFloat(q[k]) * next) / old);
  }
  q.kcal = next || '';
  render();
};
inputs.quick = (el) => {
  state.sheet.quick[el.dataset.key] = el.value;
  document.getElementById('quickPreview').innerHTML = quickPreview(state.sheet);
};
actions.quickAdd2 = () => {
  const s = state.sheet;
  const d = quickDraft(s);
  if (!d) {
    toast('カロリーを入れてください');
    return;
  }
  delete d.estimated;
  addDraft(s, d);
  s.quick = { name: '', kcal: '', protein: '', fat: '', carbs: '', base: null, size: 1 };
  render();
};

// ---- 手のひら ----

function handForm(s) {
  const total = sumN(HAND_PORTIONS.map((h) => scaleN(h.n, s.hand[h.id] || 0)));
  const count = HAND_PORTIONS.filter((h) => s.hand[h.id] > 0).length;
  return `
    <p class="small muted">量を手の大きさで数えるだけ。はかりがなくても大丈夫です。</p>
    <div class="list">${HAND_PORTIONS.map(
      (h) => `
      <div class="row hand">
        <span class="row-icon">${h.emoji}</span>
        <span class="row-main"><b>${h.label}</b> <small>${h.unit}</small><span class="sub">${h.example}</span></span>
        ${stepper('handStep', null, amountText(s.hand[h.id] || 0), `data-id="${h.id}"`)}
      </div>`,
    ).join('')}</div>
    <div class="preview"><div class="preview-kcal"><b>${int(total.kcal)}</b>kcal</div><div class="pfc"><span class="p">P ${int(total.protein)}g</span><span class="f">F ${int(total.fat)}g</span><span class="c">C ${int(total.carbs)}g</span></div></div>
    <button class="btn primary wide" data-act="handAdd" ${count ? '' : 'disabled'}>${count ? `${count}品を${s.basket ? 'かごに入れる' : '追加する'}` : '量を選んでください'}</button>`;
}
actions.handStep = (el) => {
  const s = state.sheet;
  const id = el.dataset.id;
  s.hand[id] = stepAmount(s.hand[id] || 0, 0.5, Number(el.dataset.d), 0);
  render();
};
actions.handAdd = () => {
  const s = state.sheet;
  for (const h of HAND_PORTIONS) {
    const c = s.hand[h.id] || 0;
    if (c > 0) addDraft(s, { name: c === 1 ? `${h.label}（${h.unit}）` : `${h.label}（${h.unit}×${amountText(c)}）`, servings: c, n: scaleN(h.n, c), source: 'hand' });
  }
  s.hand = {};
  render();
};

// ---- マイ食品 ----

function myFoodList(s) {
  const list = [...db.myFoods].sort((a, b) => (b.lastUsedAt || 0) - (a.lastUsedAt || 0));
  return `
    <button class="btn wide" data-act="newMyFood">＋ マイ食品を登録</button>
    <div class="list">${
      list.length
        ? list
            .map(
              (f) => `
      <button class="row food" data-act="pickMyFood" data-id="${f.id}">
        <span class="row-main">${f.components ? '🍱 ' : ''}${esc(f.name)}<span class="sub">${esc(f.servingLabel || '1食分')}・${int(f.kcal)}kcal・${pfcLine(f)}</span>
          ${f.components ? `<span class="sub">${esc(componentsText(f.components))}</span>` : ''}</span>
        <span class="chev">›</span>
      </button>`,
            )
            .join('')
        : '<div class="empty small">まだありません。プロテインやいつものお弁当を登録しておくと便利です。<br>「まとめて1品にする」でもマイ食品に保存できます。</div>'
    }</div>`;
}

function myFoodAmount(s) {
  const f = db.myFoods.find((x) => x.id === s.myPicked.id);
  if (!f) return myFoodList(s);
  const n = scaleN({ kcal: f.kcal, protein: f.protein, fat: f.fat, carbs: f.carbs }, s.myPicked.servings);
  return `
    <button class="link small" data-act="unpickMyFood">‹ 一覧にもどる</button>
    <h3 class="food-name">${esc(f.name)}</h3>
    <p class="tiny muted">${esc(f.servingLabel || '1食分')}：${int(f.kcal)}kcal・${pfcLine(f)}</p>
    ${f.components ? `<div class="card inset small"><b>中身（1食分）</b><br>${f.components.map((c) => `・${esc(c.name)} ${int(c.n.kcal)}kcal`).join('<br>')}</div>` : ''}
    <div class="amount-row">
      <button class="step-btn big" data-act="myAmount" data-d="-1">−</button>
      <span class="amount-input as-text">${amountText(s.myPicked.servings)}</span>
      <span class="amount-unit">食分</span>
      <button class="step-btn big" data-act="myAmount" data-d="1">＋</button>
    </div>
    ${splitButtons('mySplit', s.myPicked.servings)}
    <div class="preview"><div class="preview-kcal"><b>${int(n.kcal)}</b>kcal</div><div class="pfc"><span class="p">P ${num(n.protein, 1)}g</span><span class="f">F ${num(n.fat, 1)}g</span><span class="c">C ${num(n.carbs, 1)}g</span></div></div>
    <button class="btn primary wide" data-act="addMyFood">${s.basket ? 'かごに入れる' : '追加する'}</button>`;
}

actions.pickMyFood = (el) => {
  state.sheet.myPicked = { id: el.dataset.id, servings: 1 };
  render();
};
actions.unpickMyFood = () => {
  state.sheet.myPicked = null;
  render();
};
actions.myAmount = (el) => {
  const p = state.sheet.myPicked;
  p.servings = stepAmount(p.servings, 0.5, Number(el.dataset.d), 0.2);
  render();
};
actions.mySplit = (el) => {
  state.sheet.myPicked.servings = Number(el.dataset.v);
  render();
};
actions.addMyFood = () => {
  const s = state.sheet;
  const f = db.myFoods.find((x) => x.id === s.myPicked.id);
  const base = { name: f.name, servings: 1, n: { kcal: f.kcal, protein: f.protein, fat: f.fat, carbs: f.carbs }, source: 'myFood', components: f.components };
  addDraft(s, scaleDraft(base, s.myPicked.servings));
  f.lastUsedAt = Date.now();
  save();
  s.myPicked = null;
  render();
};

// ---- マイ食品の登録フォーム ----

function myFoodForm(s) {
  const f = s.form;
  const fld = (label, key, unit, placeholder) => `
    <label class="field"><span>${label}</span><span class="input-unit"><input type="number" inputmode="decimal" data-input="myForm" data-key="${key}" value="${f[key]}" placeholder="${placeholder}"><i>${unit}</i></span></label>`;
  return `
    <p class="small muted">商品の栄養成分表示を見て入れてください。</p>
    <div class="form-grid">
      <label class="field span2"><span>名前</span><input type="text" data-input="myForm" data-key="name" value="${esc(f.name)}" placeholder="例：プロテイン（ミルク割り）"></label>
      <label class="field span2"><span>1食分の量</span><input type="text" data-input="myForm" data-key="servingLabel" value="${esc(f.servingLabel)}" placeholder="例：1杯（30g）"></label>
      ${fld('カロリー', 'kcal', 'kcal', '0')}
      ${fld('たんぱく質', 'protein', 'g', '0')}
      ${fld('脂質', 'fat', 'g', '0')}
      ${fld('炭水化物', 'carbs', 'g', '0')}
    </div>
    <button class="btn primary wide" data-act="saveMyFood">登録する</button>`;
}

actions.newMyFood = () => {
  const prev = state.sheet && state.sheet.type === 'addFood' ? state.sheet : null;
  openSheet({ type: 'myFoodForm', returnTo: prev, form: { name: '', servingLabel: '1食分', kcal: '', protein: '', fat: '', carbs: '' } });
};
actions.myFoodFormBack = () => {
  state.sheet = state.sheet.returnTo;
  render();
};
inputs.myForm = (el) => {
  state.sheet.form[el.dataset.key] = el.value;
};
actions.saveMyFood = () => {
  const s = state.sheet;
  const f = s.form;
  const kcal = parseFloat(f.kcal);
  if (!f.name.trim() || !(kcal >= 0) || f.kcal === '') {
    toast('名前とカロリーを入れてください');
    return;
  }
  const food = {
    id: uid(), name: f.name.trim(), servingLabel: f.servingLabel.trim() || '1食分',
    kcal, protein: parseFloat(f.protein) || 0, fat: parseFloat(f.fat) || 0, carbs: parseFloat(f.carbs) || 0, lastUsedAt: Date.now(),
  };
  db.myFoods.push(food);
  save();
  toast('マイ食品に登録しました');
  if (s.returnTo) {
    state.sheet = s.returnTo;
    state.sheet.myPicked = { id: food.id, servings: 1 };
    render();
  } else closeSheet();
};

// ================================================================ 記録した1品の操作

function itemSheet(s) {
  const f = db.foods.find((x) => x.id === s.id);
  if (!f) return '';
  return sheetFrame(
    '記録した食事',
    `
    <h3 class="food-name">${f.source === 'group' ? '🍱 ' : ''}${esc(f.name)}</h3>
    <p class="tiny muted">${mealLabel(f.meal)}・${SOURCE_LABELS[f.source] || ''}</p>
    <div class="preview"><div class="preview-kcal"><b>${int(f.kcal)}</b>kcal</div><div class="pfc"><span class="p">P ${num(f.protein, 1)}g</span><span class="f">F ${num(f.fat, 1)}g</span><span class="c">C ${num(f.carbs, 1)}g</span></div></div>
    ${f.components ? `<div class="card inset small"><b>中身</b><br>${f.components.map((c) => `・${esc(c.name)} ${int(c.n.kcal)}kcal`).join('<br>')}</div>` : ''}
    <div class="tiny muted">量を変える</div>
    <div class="chips">${[[0.5, '×1/2'], [1 / 3, '×1/3'], [1.5, '×1.5'], [2, '×2']].map(([v, l]) => `<button class="chip" data-act="scaleItem" data-v="${v}">${l}</button>`).join('')}</div>
    <div class="tiny muted">別の食事に移す</div>
    <div class="chips">${MEALS.map((m) => `<button class="chip ${m.id === f.meal ? 'on' : ''}" data-act="moveItem" data-v="${m.id}">${m.label}</button>`).join('')}</div>
    <div class="btns col">
      ${f.components ? '<button class="btn" data-act="ungroupItem">ばらして1品ずつに戻す</button>' : ''}
      <button class="btn" data-act="itemToMyFood">マイ食品に登録する</button>
      <button class="btn" data-act="copyItemToday">${state.day === today() ? 'もう1つ追加' : '今日の食事にも追加'}</button>
      <button class="btn danger" data-act="deleteItem">削除する</button>
    </div>`,
  );
}

const currentItem = () => db.foods.find((x) => x.id === state.sheet.id);

actions.foodItem = (el) => openSheet({ type: 'item', id: el.dataset.id });
actions.scaleItem = (el) => {
  const f = currentItem();
  const factor = Number(el.dataset.v);
  const d = scaleDraft(foodDraft(f), factor);
  Object.assign(f, { name: d.name, servings: d.servings, kcal: d.n.kcal, protein: d.n.protein, fat: d.n.fat, carbs: d.n.carbs });
  if (f.components) f.components = f.components.map((c) => scaleDraft(c, factor));
  save();
  toast('量を変えました');
  render();
};
actions.moveItem = (el) => {
  currentItem().meal = el.dataset.v;
  save();
  render();
};
actions.ungroupItem = () => {
  const f = currentItem();
  for (const c of f.components) addFood(f.day, f.meal, c);
  removeFood(f.id);
  save();
  toast('ばらしました');
  closeSheet();
};
actions.itemToMyFood = () => {
  const f = currentItem();
  const name = prompt('マイ食品の名前', f.name.replace(/（PFC推定）$/, ''));
  if (name == null) return;
  db.myFoods.push({
    id: uid(), name: name.trim() || f.name, servingLabel: '1食分',
    kcal: f.kcal, protein: f.protein, fat: f.fat, carbs: f.carbs, components: f.components, lastUsedAt: Date.now(),
  });
  save();
  toast('マイ食品に登録しました');
};
actions.copyItemToday = () => {
  const f = currentItem();
  addFood(today(), mealForNow(), foodDraft(f));
  save();
  toast(`今日の${mealLabel(mealForNow())}に追加しました`);
  closeSheet();
};
actions.deleteItem = () => {
  const f = currentItem();
  if (!confirm(`「${f.name}」を削除しますか？`)) return;
  removeFood(f.id);
  save();
  toast('削除しました');
  closeSheet();
};

/** 食事の中の全部を1品にまとめる */
actions.groupMeal = (el) => {
  const meal = el.dataset.meal;
  const items = foodsOn(state.day).filter((f) => f.meal === meal);
  if (items.length < 2) return;
  const name = prompt(`${mealLabel(meal)}の${items.length}品を1品にまとめます。名前は？`, 'お弁当');
  if (name == null) return;
  const draft = groupDraft(name.trim() || 'お弁当', items.map(foodDraft));
  for (const f of items) removeFood(f.id);
  addFood(state.day, meal, draft);
  save();
  toast('1品にまとめました');
  render();
};

// ================================================================ 筋トレ

const allExercises = () => EXERCISES.concat(db.customExercises);

export function openWorkout(id) {
  const w = id ? db.workouts.find((x) => x.id === id) : null;
  openSheet({
    type: 'workout', day: state.day, id: w ? w.id : null,
    parts: w ? [...w.parts] : [], minutes: w ? w.minutes : 30,
    exercises: w && w.exercises ? w.exercises.map((e) => ({ ...e })) : [],
    picker: false, query: '',
  });
}

function workoutSheet(s) {
  if (s.picker) return sheetFrame('種目をえらぶ', exercisePicker(s), { back: 'closePicker' });
  const suggestions = allExercises().filter((e) => s.parts.includes(e.part) && !s.exercises.some((x) => x.name === e.name));
  const rows = s.exercises
    .map((e, i) => {
      const k = EXERCISE_KINDS[e.kind];
      return `
      <div class="ex-row">
        <div class="ex-head"><b>${esc(e.name)}</b><button class="link danger small" data-act="exRemove" data-i="${i}">外す</button></div>
        <div class="ex-steppers">
          ${stepper('exAmount', null, `${e.amount}${k.unit}`, `data-i="${i}"`)}
          ${k.usesSets ? stepper('exSets', null, `${e.sets}セット`, `data-i="${i}"`) : ''}
        </div>
      </div>`;
    })
    .join('');
  return sheetFrame(
    s.id ? '筋トレを直す' : '筋トレを記録',
    `
    <div class="tiny muted">鍛えた部位</div>
    <div class="chips wrap">${BODY_PARTS.map((p) => `<button class="chip ${s.parts.includes(p.id) ? 'on' : ''}" data-act="togglePart" data-v="${p.id}">${p.label}</button>`).join('')}</div>
    ${suggestions.length ? `<div class="tiny muted">おすすめの種目</div><div class="chips wrap">${suggestions.slice(0, 10).map((e) => `<button class="chip ghost" data-act="exAdd" data-name="${esc(e.name)}">＋ ${esc(e.name)}</button>`).join('')}</div>` : ''}
    <div class="section-head"><h3>やった種目</h3><button class="link" data-act="openPicker">＋ 種目を追加</button></div>
    ${rows || '<p class="small muted">種目は入れなくても記録できます。</p>'}
    <div class="section-head"><h3>時間</h3></div>
    ${stepper('workoutMinutes', null, `${s.minutes}分`)}
    <button class="btn primary wide" data-act="saveWorkout">保存する</button>
    ${s.id ? '<button class="btn danger wide" data-act="deleteWorkout">この記録を削除</button>' : ''}`,
  );
}

function exercisePicker(s) {
  const key = normalize(s.query || '');
  const list = allExercises().filter((e) => !key || normalize(e.name).includes(key));
  const order = s.parts.concat(BODY_PARTS.map((p) => p.id).filter((p) => !s.parts.includes(p)));
  const exact = key && allExercises().some((e) => normalize(e.name) === key);
  return `
    <input type="search" class="search" placeholder="種目をさがす・新しく入れる" data-input="exQuery" value="${esc(s.query)}">
    <div id="exList">${exerciseList(s, list, order, exact)}</div>`;
}

function exerciseList(s, list, order, exact) {
  const custom = s.query.trim() && !exact
    ? `<div class="custom-ex"><span class="small">「${esc(s.query.trim())}」の数え方：</span>${Object.entries({ reps: '回数', seconds: '秒', minutes: '分' })
        .map(([k, l]) => `<button class="chip" data-act="exCustom" data-kind="${k}">${l}</button>`)
        .join('')}</div>`
    : '';
  return (
    custom +
    order
      .map((part) => {
        const items = list.filter((e) => e.part === part);
        if (!items.length) return '';
        return `<div class="tiny muted group-label">${partLabel(part)}</div><div class="list">${items
          .map((e) => `<button class="row" data-act="exAdd" data-name="${esc(e.name)}" data-back="1"><span class="row-main">${esc(e.name)}</span>${s.exercises.some((x) => x.name === e.name) ? '<span class="ok">✓</span>' : ''}</button>`)
          .join('')}</div>`;
      })
      .join('')
  );
}

actions.addWorkout = () => openWorkout(null);
actions.editWorkout = (el) => openWorkout(el.dataset.id);
actions.togglePart = (el) => {
  const s = state.sheet;
  const v = el.dataset.v;
  s.parts = s.parts.includes(v) ? s.parts.filter((p) => p !== v) : s.parts.concat(v);
  render();
};
actions.openPicker = () => {
  state.sheet.picker = true;
  state.sheet.query = '';
  render();
};
actions.closePicker = () => {
  state.sheet.picker = false;
  render();
};
inputs.exQuery = (el) => {
  const s = state.sheet;
  s.query = el.value;
  const key = normalize(s.query);
  const list = allExercises().filter((e) => !key || normalize(e.name).includes(key));
  const order = s.parts.concat(BODY_PARTS.map((p) => p.id).filter((p) => !s.parts.includes(p)));
  document.getElementById('exList').innerHTML = exerciseList(s, list, order, key && allExercises().some((e) => normalize(e.name) === key));
};
function addExercise(s, ex) {
  if (s.exercises.some((x) => x.name === ex.name)) return;
  const k = EXERCISE_KINDS[ex.kind];
  const last = db.exerciseLast[ex.name];
  s.exercises.push({ name: ex.name, kind: ex.kind, amount: last ? last[0] : k.defaultAmount, sets: last ? last[1] : 3 });
  if (!s.parts.includes(ex.part)) s.parts.push(ex.part);
}
actions.exAdd = (el) => {
  const s = state.sheet;
  const ex = allExercises().find((e) => e.name === el.dataset.name);
  addExercise(s, ex);
  if (el.dataset.back) s.picker = false;
  render();
};
actions.exCustom = (el) => {
  const s = state.sheet;
  const name = s.query.trim();
  const part = s.parts[0] || (el.dataset.kind === 'minutes' ? 'cardio' : 'fullBody');
  const ex = { name, part, kind: el.dataset.kind };
  db.customExercises.push(ex);
  save();
  addExercise(s, ex);
  s.picker = false;
  render();
};
actions.exRemove = (el) => {
  state.sheet.exercises.splice(Number(el.dataset.i), 1);
  render();
};
actions.exAmount = (el) => {
  const e = state.sheet.exercises[Number(el.dataset.i)];
  const k = EXERCISE_KINDS[e.kind];
  e.amount = Math.max(k.step, e.amount + k.step * Number(el.dataset.d));
  render();
};
actions.exSets = (el) => {
  const e = state.sheet.exercises[Number(el.dataset.i)];
  e.sets = Math.max(1, e.sets + Number(el.dataset.d));
  render();
};
actions.workoutMinutes = (el) => {
  const s = state.sheet;
  s.minutes = Math.max(5, s.minutes + 5 * Number(el.dataset.d));
  render();
};
actions.saveWorkout = () => {
  const s = state.sheet;
  if (!s.parts.length) {
    toast('鍛えた部位を選んでください');
    return;
  }
  const record = { day: s.day, parts: s.parts, minutes: s.minutes, exercises: s.exercises };
  if (s.id) Object.assign(db.workouts.find((w) => w.id === s.id), record);
  else db.workouts.push({ id: uid(), loggedAt: Date.now(), ...record });
  for (const e of s.exercises) db.exerciseLast[e.name] = [e.amount, e.sets];
  save();
  toast('筋トレを記録しました');
  closeSheet();
};
actions.deleteWorkout = () => {
  if (!confirm('この筋トレの記録を削除しますか？')) return;
  db.workouts = db.workouts.filter((w) => w.id !== state.sheet.id);
  save();
  toast('削除しました');
  closeSheet();
};
