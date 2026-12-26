/** لغة أهل طلاب الحلقة الصباحية. تُحفظ في الجهاز، وبقية الموقع بالعربية دائمًا. */
export type Lang = "ar" | "en";
export const LANG_COOKIE = "lang";

/** ما اختاره من قبل، وإلا فلغة جواله */
export const langOf = (saved: string | undefined, accept: string | null): Lang => (saved === "ar" || saved === "en" ? saved : accept && !/^\s*ar/i.test(accept) && !/[,\s]ar\b/i.test(accept) ? "en" : "ar");
export const saveLang = (l: Lang) => {
  document.cookie = `${LANG_COOKIE}=${l}; path=/; max-age=31536000; samesite=lax`;
};
