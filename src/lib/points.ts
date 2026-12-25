/** قيم النقاط وأسبابها المشتركة بين صفحات الإدارة والمعلم. */
export const POINT_AMOUNTS = [1, 2, 5, 10, 15, 20, 25] as const;
export const POINT_AMOUNTS_MINUS = [1, 2, 5, 10] as const;

export const POINT_REASONS_PLUS = ["حفظ", "مراجعة", "تلاوة متقنة", "مشاركة", "سلوك حسن", "انضباط"] as const;
export const POINT_REASONS_MINUS = ["عدم الحفظ", "سلوك", "تأخر", "إزعاج"] as const;
