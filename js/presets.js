// アプリに最初から入っている、固定のデータ（iPhone版と同じ値）

export const MEALS = [
  { id: 'breakfast', label: '朝食', icon: '🌅' },
  { id: 'lunch', label: '昼食', icon: '☀️' },
  { id: 'dinner', label: '夕食', icon: '🌙' },
  { id: 'snack', label: '間食', icon: '☕' },
];
export const mealLabel = (id) => (MEALS.find((m) => m.id === id) || MEALS[3]).label;

export const SOURCE_LABELS = {
  catalog: '食品リスト',
  quick: 'ざっくり入力',
  hand: '手のひら',
  myFood: 'マイ食品',
  template: 'テンプレート',
  group: 'まとめ',
};

/** 手のひら法の単位。1単位あたりの目安 */
export const HAND_PORTIONS = [
  { id: 'protein', emoji: '🍖', label: '主菜', unit: '手のひら1枚', example: '肉・魚100g、卵2個、豆腐半丁', n: { kcal: 140, protein: 22, fat: 5, carbs: 0 } },
  { id: 'staple', emoji: '🍚', label: '主食', unit: '茶碗1杯', example: 'ご飯150g、食パン1.5枚、麺0.7玉', n: { kcal: 240, protein: 4, fat: 0.5, carbs: 55 } },
  { id: 'vegetable', emoji: '🥦', label: '野菜', unit: 'こぶし1つ', example: 'サラダ、おひたし、野菜炒め', n: { kcal: 25, protein: 1, fat: 0, carbs: 5 } },
  { id: 'fat', emoji: '🥜', label: '油・ナッツ', unit: '親指1本', example: '油小さじ2、ナッツ10粒', n: { kcal: 80, protein: 0, fat: 9, carbs: 0 } },
  { id: 'fried', emoji: '🍤', label: '揚げ物・こってり', unit: '1品', example: '唐揚げ、天ぷら、カレー、ラーメンの脂', n: { kcal: 90, protein: 0, fat: 10, carbs: 0 } },
  { id: 'fruit', emoji: '🍎', label: '果物', unit: 'こぶし1つ', example: 'りんご半分、バナナ1本', n: { kcal: 60, protein: 0.5, fat: 0, carbs: 15 } },
  { id: 'dairy', emoji: '🥛', label: '乳製品', unit: '1杯', example: '牛乳200ml、ヨーグルト1個', n: { kcal: 135, protein: 7, fat: 8, carbs: 10 } },
];

/** よくある外食の目安（1食分） */
export const QUICK_PRESETS = [
  { name: '定食', n: { kcal: 800, protein: 32, fat: 25, carbs: 110 } },
  { name: 'ラーメン', n: { kcal: 700, protein: 25, fat: 25, carbs: 90 } },
  { name: 'パスタ', n: { kcal: 750, protein: 24, fat: 28, carbs: 98 } },
  { name: '丼もの', n: { kcal: 850, protein: 30, fat: 25, carbs: 120 } },
  { name: 'カレー', n: { kcal: 850, protein: 22, fat: 30, carbs: 120 } },
  { name: 'そば・うどん', n: { kcal: 500, protein: 18, fat: 8, carbs: 85 } },
  { name: 'ハンバーガーセット', n: { kcal: 900, protein: 28, fat: 45, carbs: 95 } },
  { name: 'コンビニ弁当', n: { kcal: 700, protein: 22, fat: 25, carbs: 95 } },
  { name: '居酒屋のつまみ', n: { kcal: 900, protein: 50, fat: 55, carbs: 50 } },
  { name: '焼肉', n: { kcal: 1100, protein: 55, fat: 75, carbs: 50 } },
  { name: 'カフェの軽食', n: { kcal: 450, protein: 15, fat: 20, carbs: 52 } },
];

/** PFCが分からないときの外食の平均的な割合 */
export const QUICK_RATIO = { protein: 0.15, fat: 0.3, carbs: 0.55 };

export const BODY_PARTS = [
  { id: 'chest', label: '胸' },
  { id: 'back', label: '背中' },
  { id: 'shoulders', label: '肩' },
  { id: 'arms', label: '腕' },
  { id: 'legs', label: '脚' },
  { id: 'abs', label: '腹' },
  { id: 'fullBody', label: '全身' },
  { id: 'cardio', label: '有酸素' },
];
export const partLabel = (id) => (BODY_PARTS.find((p) => p.id === id) || {}).label || id;

export const EXERCISE_KINDS = {
  reps: { unit: '回', defaultAmount: 10, step: 1, usesSets: true },
  seconds: { unit: '秒', defaultAmount: 30, step: 10, usesSets: true },
  minutes: { unit: '分', defaultAmount: 20, step: 5, usesSets: false },
};

export const EXERCISES = [
  ['腕立て伏せ', 'chest', 'reps'], ['膝つき腕立て', 'chest', 'reps'], ['ベンチプレス', 'chest', 'reps'], ['ダンベルプレス', 'chest', 'reps'],
  ['懸垂', 'back', 'reps'], ['ラットプルダウン', 'back', 'reps'], ['ダンベルロウ', 'back', 'reps'], ['バックエクステンション', 'back', 'reps'],
  ['ショルダープレス', 'shoulders', 'reps'], ['サイドレイズ', 'shoulders', 'reps'], ['パイクプッシュアップ', 'shoulders', 'reps'],
  ['アームカール', 'arms', 'reps'], ['ディップス', 'arms', 'reps'], ['フレンチプレス', 'arms', 'reps'],
  ['スクワット', 'legs', 'reps'], ['ランジ', 'legs', 'reps'], ['ブルガリアンスクワット', 'legs', 'reps'], ['ヒップリフト', 'legs', 'reps'], ['カーフレイズ', 'legs', 'reps'],
  ['プランク', 'abs', 'seconds'], ['サイドプランク', 'abs', 'seconds'], ['クランチ', 'abs', 'reps'], ['レッグレイズ', 'abs', 'reps'],
  ['バーピー', 'fullBody', 'reps'], ['マウンテンクライマー', 'fullBody', 'seconds'], ['ケトルベルスイング', 'fullBody', 'reps'],
  ['ウォーキング（早歩き）', 'cardio', 'minutes'], ['ランニング', 'cardio', 'minutes'], ['縄跳び', 'cardio', 'minutes'], ['エアロバイク', 'cardio', 'minutes'],
].map(([name, part, kind]) => ({ name, part, kind }));
