import type { Heard } from "@/lib/plan";

/** التقديرات للحفظ وللمراجعة. الرقم هو ترتيبه هنا. */
export const RATES = ["ممتاز", "جيد جدًا", "جيد", "مقبول", "ضعيف", "لم يحفظ"] as const;
export const RATE_COLORS = ["#307036", "#1173AE", "#0F6B6B", "#8A5A0A", "#9A4A22", "#A8321E"] as const;
/** «لم يحفظ»: يصير ما عليه تعويضًا */
export const FAIL = 5;

/** درجة كل تقدير من 100، لحساب المعدل */
export const SCORE = [100, 90, 80, 70, 60, 40] as const;
/** أقرب تقدير لمعدل */
export const rateOfScore = (v: number) => SCORE.reduce((best, s, i) => (Math.abs(s - v) < Math.abs(SCORE[best] - v) ? i : best), 0);

export interface Tasmee {
  h: number | null;
  m: number | null;
  /** ما سُمّع في كل جزء. تخلو منها السجلات القديمة. */
  hx?: Heard;
  mx?: Heard;
  by: string;
  at: string;
  /** حركات النقاط التلقائية، لتُستبدل إن غُيّر التقدير */
  tx?: string[];
}
export interface StudentExtra {
  /** الأجزاء المحفوظة */
  juz?: number;
}
export interface Leave {
  reason?: string;
  at: string;
}
