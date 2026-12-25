import { SURAHS, surahName } from "@/lib/id/surahs";
import { nextPos, type Dir, type Pos } from "@/lib/id/mushaf";
import { FAIL } from "@/lib/tasmee";

/** كم وجهًا على الطالب كل يوم. تضعه الإدارة، وnull لمن لم يوضع منهجه. */
export interface Plan {
  h: number | null;
  m: number | null;
  /** منذ متى كل منهج [اليوم، الحفظ، المراجعة]: الغياب يُعوّض بمنهج يومه، ولا يُحسب ما قبل وضعه */
  log?: [string, number | null, number | null][];
}
/** مناهج حُفظت أول يوم قبل أن يُكتب تاريخها */
const FIRST_DAY = "2026-12-25";
const logOf = (p: Plan) => p.log ?? [[FIRST_DAY, p.h, p.m]];
export const planOn = (p: Plan, part: Part, day: string) => logOf(p).filter(([d]) => d <= day).at(-1)?.[part === "h" ? 1 : 2] ?? null;
export function changePlan(old: Plan | null, { h, m }: Plan, today: string): Plan {
  const log = old ? logOf(old) : [];
  const last = log.at(-1);
  return { h, m, log: last && last[1] === h && last[2] === m ? log : [...log.filter(([d]) => d < today), [today, h, m]] };
}
export type Part = "h" | "m";
export const PARTS = ["h", "m"] as const;
export const PART_NAME = { h: "الحفظ", m: "المراجعة" } as const;
export const NO_PLAN: Plan = { h: null, m: null };
export const MAX_PAGES = 40;

/** ما يدخله المعلم لكل جزء */
export interface PartIn {
  r: number;
  /** الأوجه التي سمّعها */
  p: number;
  f: Pos | null;
  t: Pos | null;
}
/** يُحفظ مع التقدير: ما سُمّع، ومنهج ذلك اليوم، وما كان عليه من تعويض قبله */
export interface Heard {
  p: number;
  n: number | null;
  o: number;
  f: Pos | null;
  t: Pos | null;
}

/**
 * سجل التعويض لكل طالب: أثر كل يوم على تعويضه، وتعديلات الإدارة. الرصيد لا يُحفظ بل يُجمع منه،
 * فإذا غيّر المعلم تقديرًا أو تراجع عنه صحّ الرصيد وحده.
 */
export interface Ledger {
  /** [الأثر، من، إلى، 1 إن لم يحفظ]. المواضع لآخر الأيام فقط. */
  d: Record<string, Partial<Record<Part, [number, Pos?, Pos?, (0 | 1)?]>>>;
  a?: Record<string, [number, number]>;
}
export const EMPTY: Ledger = { d: {} };

/** لم يحفظ: يُعوّض منهج اليوم كاملًا. سمّع أقل من منهجه: يُعوّض الباقي. سمّع أكثر: ينقص من تعويضه. */
export const effect = (plan: number | null, r: number, p: number) => (r === FAIL ? (plan ?? p) : plan === null ? 0 : plan - p);

/**
 * ما عليه من تعويض بين يومين، ولا يقل عن صفر، فالزيادة لا تُدّخر.
 * away: أيام غيابه بلا عذر، ويُعوّض منهجها كاملًا ما لم يُسجَّل له تسميع فيها.
 */
export function owed(part: Part, { ledger: l = EMPTY, plan = NO_PLAN, away = [], from, to, skip }: { ledger?: Ledger; plan?: Plan; away?: string[]; from: string; to: string; skip?: string }) {
  const missed = new Set(away);
  const k = part === "h" ? 0 : 1;
  let v = 0;
  for (const day of [...new Set([...Object.keys(l.d), ...Object.keys(l.a ?? {}), ...away])].sort()) {
    if (day < from || day > to) continue;
    if (day !== skip) v = Math.max(0, v + (l.d[day] ? (l.d[day][part]?.[0] ?? 0) : missed.has(day) ? (planOn(plan, part, day) ?? 0) : 0));
    v = Math.max(0, v + (l.a?.[day]?.[k] ?? 0));
  }
  return v;
}

const KEEP = 6;
/** يضع أثر يوم في السجل (أو يزيله)، ويخفف الأيام القديمة */
export function withDay(l: Ledger, day: string, parts: Partial<Record<Part, { delta: number; x: PartIn }>>): Ledger {
  const d = { ...l.d };
  delete d[day];
  const entry: Ledger["d"][string] = {};
  for (const k of PARTS) {
    const v = parts[k];
    if (v) entry[k] = v.x.f && v.x.t ? [v.delta, v.x.f, v.x.t, v.x.r === FAIL ? 1 : 0] : [v.delta];
  }
  if (Object.keys(entry).length) d[day] = entry;
  const recent = new Set(Object.keys(d).sort().slice(-KEEP));
  for (const [date, e] of Object.entries(d)) {
    if (recent.has(date)) continue;
    // يبقى اليوم ولو بلا أثر، ليُعرف أنه سمّع فيه
    d[date] = Object.fromEntries(PARTS.flatMap((k) => (e[k]?.[0] ? [[k, [e[k][0]]]] : [])));
  }
  return { ...l, d };
}

/** من أين يبدأ اليوم: بعد آخر ما سمّع، أو من بدايته إن لم يحفظه. ومعه اتجاه حفظه كما ظهر من أيامه. */
export function startOf(l: Ledger | undefined, part: Part, before: string): { at: Pos | null; dir: Dir } {
  const L = Object.entries(l?.d ?? {})
    .filter(([day, e]) => day < before && e[part]?.[1])
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([, e]) => e[part]!);
  const last = L.at(-1);
  if (!last) return { at: null, dir: 1 };
  const [, f, t, failed] = last as [number, Pos, Pos, 0 | 1];
  const path = L.flatMap((e) => [e[1]![0], e[2]![0]]);
  let dir: Dir = guessDir(t[0]);
  for (let i = path.length - 1; i > 0; i--)
    if (path[i] !== path[i - 1]) {
      dir = path[i] > path[i - 1] ? 1 : -1;
      break;
    }
  return { at: failed ? f : nextPos(t, dir), dir };
}
/** من بدأ بالأجزاء الأخيرة فالغالب أنه يصعد من الناس */
export const guessDir = (surah: number): Dir => (surah >= 58 ? -1 : 1);

export const okPos = (p: Pos | null) => p === null || (Array.isArray(p) && Number.isInteger(p[0]) && p[0] >= 1 && p[0] <= 114 && Number.isInteger(p[1]) && p[1] >= 1 && p[1] <= SURAHS[p[0] - 1][1]);
export const okPages = (v: number) => typeof v === "number" && v >= 0 && v <= MAX_PAGES && Number.isInteger(v * 2);

/** «وجه ونصف»، «3 أوجه»، «12 وجهًا» */
export function nPages(v: number) {
  const n = Math.floor(v);
  const h = v > n;
  if (!n) return h ? "نصف وجه" : "لا شيء";
  const t = n === 1 ? "وجه" : n === 2 ? "وجهان" : n % 100 > 2 && n % 100 < 11 ? `${n} أوجه` : `${n} وجهًا`;
  return h ? `${t} ونصف` : t;
}
export const owedText = (h: number, m: number) => [h ? `${nPages(h)} حفظًا` : "", m ? `${nPages(m)} مراجعة` : ""].filter(Boolean).join("، و");
export const planText = (p: Plan) =>
  p.h === null && p.m === null ? "" : [p.h ? `الحفظ ${nPages(p.h)}` : p.h === 0 ? "بلا حفظ" : "", p.m ? `المراجعة ${nPages(p.m)}` : p.m === 0 ? "بلا مراجعة" : ""].filter(Boolean).join("، ");
/** «من الملك 1 إلى القلم 20»، أو «الملك، من 1 إلى 30» */
export const rangeText = (f: Pos, t: Pos) => (f[0] === t[0] ? `${surahName(f[0])}، ${f[1] === t[1] ? `الآية ${f[1]}` : `من ${f[1]} إلى ${t[1]}`}` : `من ${surahName(f[0])} ${f[1]} إلى ${surahName(t[0])} ${t[1]}`);
