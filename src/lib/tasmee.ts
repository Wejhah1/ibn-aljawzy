/** تقدير واحد للحفظ وواحد للمراجعة. الرقم هو ترتيبه هنا. */
export const RATES = ["ممتاز", "جيد جدًا", "جيد", "يعيد"] as const;
export const RATE_COLORS = ["#307036", "#1173AE", "#8A5A0A", "#A8321E"] as const;

/** درجة كل تقدير من 100، لحساب المعدل */
export const SCORE = [100, 90, 80, 60] as const;

export interface Tasmee {
  h: number | null;
  m: number | null;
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
