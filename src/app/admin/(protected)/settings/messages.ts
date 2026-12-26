/** نصوص رسائل واتساب بكلمات عربية بين قوسين، وتُحفظ في القاعدة بأسمائها الأصلية */
export const WORDS = { name: "اسم الطالب", circle: "الحلقة", day: "اليوم", date: "التاريخ", program: "المجمع", mosque: "المسجد", barcode: "رقم الطالب" } as const;
type Word = keyof typeof WORDS;
export const SAMPLE: Record<Word, string> = { name: "يوسف سامي", circle: "الشيخ عبد العزيز بن باز", day: "الأحد", date: "18/7/1448 هـ", program: "مجمع الطرباق القرآني", mosque: "مسجد الطرباق", barcode: "1024" };

const day: Word[] = ["name", "day", "date", "circle", "program", "mosque"];
export const MESSAGES = {
  absent: { title: "رسالة الغياب", sub: "بعد إنهاء اليوم", contexts: ["attendance_absent"], words: day },
  late: { title: "رسالة التأخر", sub: "من كشف الحضور", contexts: ["attendance_late"], words: day },
  // نصّان في القاعدة، من ملف الطالب ومن مسح البطاقة، ونكتبهما معًا
  contact: { title: "رسالة التواصل", sub: "بداية المحادثة مع ولي الأمر", contexts: ["students_list_contact", "quick_ops_contact"], words: ["name", "circle", "barcode", "program", "mosque"] },
} as const satisfies Record<string, { title: string; sub: string; contexts: readonly string[]; words: readonly Word[] }>;
export type MessageKey = keyof typeof MESSAGES;

export const toArabic = (body: string) => body.replace(/\{(\w+)\}/g, (m, k: string) => (k in WORDS ? `{${WORDS[k as Word]}}` : m));
/** يعيد النص للحفظ، أو الكلمة التي لا يعرفها الموقع في هذه الرسالة */
export function toSaved(text: string, key: MessageKey): { body: string; bad?: string } {
  let bad: string | undefined;
  const words: readonly Word[] = MESSAGES[key].words;
  const body = text.replace(/\{([^{}]*)\}/g, (m, w: string) => {
    const k = words.find((x) => WORDS[x] === w.trim());
    if (!k) bad ??= m;
    return k ? `{${k}}` : m;
  });
  return { body, bad };
}
