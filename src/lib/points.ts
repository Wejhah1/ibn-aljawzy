import { FAIL } from "@/lib/tasmee";

/** قيم النقاط وأسبابها المشتركة بين صفحات الإدارة والمعلم. */
export const POINT_AMOUNTS = [1, 2, 5, 10, 15, 20, 25] as const;
export const POINT_AMOUNTS_MINUS = [1, 2, 5, 10] as const;

export const POINT_REASONS_PLUS = ["حفظ", "مراجعة", "تلاوة متقنة", "مشاركة", "سلوك حسن", "انضباط"] as const;
export const POINT_REASONS_MINUS = ["عدم الحفظ", "سلوك", "تأخر", "إزعاج"] as const;

/** نقاط التسميع التلقائية. نقاط الحضور في attendance_auto_points_settings كما كانت. */
export interface PointRules {
  on: boolean;
  /** سمّع حفظًا ولم يكن «لم يحفظ» */
  hifz: number;
  /** راجع ولم يكن «لم يحفظ» */
  murajaa: number;
  /** زيادة لمن أخذ «ممتاز» في الحفظ */
  best: number;
}
export const DEFAULT_RULES: PointRules = { on: false, hifz: 10, murajaa: 5, best: 5 };

export function tasmeePoints(rules: PointRules, h: number | null, m: number | null): { points: number; reason: string }[] {
  if (!rules.on) return [];
  const out: { points: number; reason: string }[] = [];
  if (h != null && h < FAIL && rules.hifz) out.push({ points: rules.hifz, reason: "حفظ اليوم" });
  if (m != null && m < FAIL && rules.murajaa) out.push({ points: rules.murajaa, reason: "مراجعة اليوم" });
  if (h === 0 && rules.best) out.push({ points: rules.best, reason: "تسميع ممتاز" });
  return out;
}
