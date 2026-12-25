export const LEVELS = [0, 250, 750, 1500, 3000] as const;

/** المستوى من 1 إلى 5، والباقي للمستوى التالي، ونسبة التقدم فيه */
export function levelOf(points: number) {
  const level = Math.max(1, LEVELS.filter((v) => points >= v).length);
  const from = LEVELS[level - 1];
  const next: number | undefined = LEVELS[level];
  return {
    level,
    left: next === undefined ? 0 : next - points,
    pct: next === undefined ? 100 : Math.max(0, Math.min(100, ((points - from) / (next - from)) * 100)),
  };
}

/** أوسمة الهوية الثمانية: الاسم والنقاط ورقم الرسم W0…W7 */
export const MEDALS = [
  { name: "حفظ متقن", points: 15 },
  { name: "أول الحاضرين", points: 5 },
  { name: "بطل المراجعة", points: 10 },
  { name: "صوت جميل", points: 10 },
  { name: "حقّق هدفه", points: 20 },
  { name: "شهر بلا غياب", points: 25 },
  { name: "أتمّ جزءًا", points: 100 },
  { name: "ختم القرآن", points: 500 },
] as const;

const plain = (s: string) => s.replace(/[\u064B-\u0652]/g, "").trim();
/** رسم الوسام من اسمه، أو وسام ثابت لأي اسم آخر */
export function medalArt(name: string) {
  const k = MEDALS.findIndex((m) => plain(m.name) === plain(name));
  if (k >= 0) return `W${k}`;
  let h = 0;
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) % 997;
  return `W${h % 5}`;
}
