
export interface Exam {
  /** يوم الاختبار YYYY-MM-DD */
  date: string;
  over: boolean;
  /** نُشرت النتائج لأولياء الأمور */
  published?: boolean;
}
export interface ExamResult {
  /** [السورة، الآية] */
  from: [number, number];
  to: [number, number];
  /** لكل سؤال من الخمسة: [خطأ جلي، خطأ يسير] */
  q: [number, number][];
  tajweed: number;
  behaviour: number;
  /** المواظبة كما حُسبت من سجل الحضور، أو كما عدّلها المدير */
  attendance: number;
  by: string;
  at: string;
}

/** الحفظ من 50: ينقص الجلي درجة واليسير نصف درجة */
export const hifzScore = (q: [number, number][]) => Math.max(0, 50 - q.reduce((a, [j, y]) => a + j + y * 0.5, 0));
export const totalScore = (r: Pick<ExamResult, "q" | "tajweed" | "behaviour" | "attendance">) => hifzScore(r.q) + r.tajweed + r.behaviour + r.attendance;
/** المواظبة من 15: نسبة أيام الحضور، والمستأذن لا يُحسب عليه */
export const attendanceScore = (c: { present: number; late: number; absent: number }) => {
  const n = c.present + c.late + c.absent;
  return n ? Math.round(((c.present + c.late) / n) * 15) : 15;
};
export const gradeOf = (t: number) => (t >= 90 ? "ممتاز" : t >= 80 ? "جيد جدًا" : t >= 70 ? "جيد" : t >= 60 ? "مقبول" : "يعيد");
