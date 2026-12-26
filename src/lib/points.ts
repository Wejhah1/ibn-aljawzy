import { FAIL, type Tasmee } from "@/lib/tasmee";
import { nPages } from "@/lib/plan";

/** قيم النقاط وأسبابها المشتركة بين صفحات الإدارة. */
export const POINT_AMOUNTS = [1, 2, 5, 10, 15, 20, 25] as const;
export const POINT_AMOUNTS_MINUS = [1, 2, 5, 10] as const;

export const POINT_REASONS_PLUS = ["حفظ", "مراجعة", "تلاوة متقنة", "مشاركة", "سلوك حسن", "انضباط"] as const;
export const POINT_REASONS_MINUS = ["عدم الحفظ", "سلوك", "تأخر", "إزعاج"] as const;

/** نقاط التسميع التلقائية. قيمة سالبة تعني خصمًا. نقاط الحضور في attendance_auto_points_settings. */
export interface PointRules {
  on: boolean;
  /** أتمّ ما عليه من الحفظ في منهجه */
  hifz: number;
  /** كل نصف وجه حفظ زاده على منهجه وتعويضه، بحسب منهجه: دون الوجه، ومن وجه إلى أقل من وجهين، ووجهان فأكثر */
  more0: number;
  more1: number;
  more2: number;
  /** أكثر ما يُحسب من أنصاف الأوجه الزائدة في اليوم */
  moreMax: number;
  /** «لم يحفظ» في الحفظ */
  hifzFail: number;
  /** زيادة لمن أخذ «ممتاز» في الحفظ */
  best: number;
  murajaa: number;
  /** كل وجه مراجعة كامل زاده، وأكثر ما يُحسب منه في اليوم */
  mMore: number;
  mMoreMax: number;
  murajaaFail: number;
}
export const DEFAULT_RULES: PointRules = { on: false, hifz: 10, more0: 1, more1: 2, more2: 3, moreMax: 3, hifzFail: 0, best: 5, murajaa: 5, mMore: 1, mMoreMax: 3, murajaaFail: 0 };
/** قيم الزائد وحدوده لا تكون خصمًا */
export const NOT_MINUS: readonly (keyof PointRules)[] = ["more0", "more1", "more2", "moreMax", "mMore", "mMoreMax"];
/** قيمة نصف الوجه الزائد ترتفع مع منهج الطالب، فالزيادة أصعب على صاحب المنهج الكبير */
export const moreValue = (r: PointRules, plan: number) => (plan < 1 ? r.more0 : plan < 2 ? r.more1 : r.more2);

/** بند يمنحه المشرفون بأيديهم، للقائمة المعلّقة: النص وقيمته */
export interface ManualPoint {
  t: string;
  p: number;
}
export const MANUAL_MAX = 40;
export const cleanManual = (L: unknown): ManualPoint[] =>
  (Array.isArray(L) ? L : [])
    .map((x) => ({ t: String(x?.t ?? "").replace(/\s+/g, " ").trim().slice(0, 70), p: cleanPoints(x?.p) }))
    .filter((x) => x.t)
    .slice(0, MANUAL_MAX);
export const cleanPoints = (v: unknown) => Math.max(-1000, Math.min(1000, Math.round(Number(v) || 0)));

/** أنواع نقاط التسميع: لكل نوع حركة واحدة على الأكثر لكل طالب في اليوم */
export const TASMEE_KINDS = ["h", "hx", "hf", "b", "m", "mx", "mf"] as const;
export type TasmeeKind = (typeof TASMEE_KINDS)[number];
export interface TasmeePoint {
  kind: TasmeeKind;
  points: number;
  reason: string;
}

/**
 * ما يستحقه من تسميع اليوم. من سمّع أقل من منهجه لا يأخذ شيئًا، ولو كان «ممتاز»، ولا يُخصم منه.
 * التعويض بلا نقاط: الزيادة تسدّه أولًا، وما بقي بعدها أوجه زائدة. ومن لا منهج له يكفيه أن يسمّع.
 */
export function tasmeePoints(rules: PointRules, t: Pick<Tasmee, "h" | "m" | "hx" | "mx">): TasmeePoint[] {
  if (!rules.on) return [];
  const out: TasmeePoint[] = [];
  const add = (kind: TasmeeKind, points: number, reason: string) => {
    if (points) out.push({ kind, points, reason });
  };
  for (const k of ["h", "m"] as const) {
    const r = t[k];
    if (r == null) continue;
    const [name, full, fail] = k === "h" ? (["الحفظ", rules.hifz, rules.hifzFail] as const) : (["المراجعة", rules.murajaa, rules.murajaaFail] as const);
    if (r === FAIL) {
      add(`${k}f`, fail, k === "h" ? "لم يحفظ درسه" : "لم يحفظ مراجعته");
      continue;
    }
    const e = k === "h" ? t.hx : t.mx;
    const n = e?.n ?? null;
    if (e && n !== null && e.p < n) continue;
    if (!e || n !== 0) add(k, full, `أتمّ ${name}`);
    const extra = e && n !== null ? Math.max(0, e.p - n - e.o) : 0;
    if (extra) add(`${k}x`, k === "h" ? Math.min(extra * 2, rules.moreMax) * moreValue(rules, n!) : Math.min(Math.floor(extra), rules.mMoreMax) * rules.mMore, `زاد ${nPages(extra)} في ${name}`);
    if (k === "h" && r === 0) add("b", rules.best, "تسميع ممتاز");
  }
  return out;
}

const ATT = { present: "حضور", late: "حضور متأخر", excused: "استئذان", absent: "غياب بلا عذر" } as const;
/** سبب حركة الحضور من حالة اليوم نفسه، فالقاعدة تكتب لها كلها سببًا واحدًا */
export const attendanceReason = (status?: string | null) => ATT[status as keyof typeof ATT] ?? "حضور";
