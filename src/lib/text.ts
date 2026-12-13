/**
 * أدوات تنظيف النصوص المشتركة بين المتصفح والخادم (بدون أي اعتماديات).
 */

const ARABIC_DIGITS = /[٠-٩۰-۹]/g;
// علامات الاتجاه والمسافات الصفرية التي تلتصق بالنص عند النسخ من الجوال/واتساب
const INVISIBLE = /[​-‏‪-‮⁦-⁩﻿]/g;
const TATWEEL = /ـ/g;
const DIACRITICS = /[ً-ٰٟ]/g;

/** يحوّل الأرقام الهندية (٠١٢٣٤٥٦٧٨٩) والفارسية (۰۱۲۳۴۵۶۷۸۹) إلى أرقام إنجليزية */
export function toEnglishDigits(value: string): string {
  // ٠ = U+0660 و ۰ = U+06F0، فآخر 4 بتات من رمز الحرف هي قيمة الرقم نفسها
  return value
    .replace(ARABIC_DIGITS, (d) => String(d.charCodeAt(0) & 0xf))
    .replace(/٫/g, ".") // الفاصلة العشرية العربية ٫
    .replace(/٬/g, ","); // فاصل الآلاف العربي ٬
}

/** تنظيف عام: أرقام إنجليزية، حذف المحارف الخفية والتطويل (ـــ)، ودمج المسافات */
export function cleanText(value: unknown): string {
  if (value === null || value === undefined) return "";
  return toEnglishDigits(String(value).normalize("NFKC"))
    .replace(INVISIBLE, "")
    .replace(TATWEEL, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** مفتاح مقارنة للأسماء العربية: يتجاهل الهمزات والتشكيل والتاء المربوطة والمسافات */
export function arabicKey(value: string): string {
  return cleanText(value)
    .replace(DIACRITICS, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/ؤ/g, "و")
    .replace(/ئ/g, "ي")
    .replace(/\s+/g, "")
    .toLowerCase();
}

/** يركّب الاسم الكامل من أجزائه مع تجاهل الأجزاء الفارغة */
export function composeFullName(...parts: (string | null | undefined)[]): string {
  return parts.map((p) => cleanText(p)).filter(Boolean).join(" ");
}

/**
 * يقسّم اسماً كاملاً إلى (أول / أب / عائلة) للحالات القديمة التي لا تحمل الأجزاء.
 * يحافظ على الأسماء المركّبة مثل «عبد الله» و«أبو بكر» كجزء واحد.
 */
export function splitFullName(fullName: string): { first: string; father: string; family: string } {
  const tokens = cleanText(fullName).split(" ").filter(Boolean);
  const merged: string[] = [];
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    if (/^(عبد|ابو|أبو)$/.test(t) && i + 1 < tokens.length) {
      merged.push(`${t} ${tokens[++i]}`);
    } else {
      merged.push(t);
    }
  }
  if (merged.length === 0) return { first: "", father: "", family: "" };
  if (merged.length === 1) return { first: merged[0], father: "", family: "" };
  if (merged.length === 2) return { first: merged[0], father: "", family: merged[1] };
  return { first: merged[0], father: merged.slice(1, -1).join(" "), family: merged[merged.length - 1] };
}

/**
 * فلتر بحث آمن عن الطلاب لـ PostgREST ‎.or()‎: يحوّل الأرقام الهندية، ويحذف المحارف التي تكسر الفلتر،
 * ويطابق الكود حتى لو كُتب بدون أصفار (5 ← 005)، والجوال بأي صيغة (05.. / 5.. / 966..).
 */
export function studentSearchFilter(query: string, opts: { phone?: boolean } = {}): string | null {
  const term = cleanText(query).replace(/[%,()*\\"]/g, " ").replace(/\s+/g, " ").trim();
  if (!term) return null;
  const filters = [`full_name.ilike.%${term}%`];
  if (/^\d{1,3}$/.test(term)) filters.push(`code.eq.${term.padStart(3, "0")}`);
  const digits = term.replace(/[\s+-]/g, "");
  if (opts.phone && /^\d{4,}$/.test(digits)) {
    const core = digits.replace(/^(00966|966)/, "").replace(/^0+/, "");
    if (core.length >= 4) filters.push(`guardian_phone.ilike.%${core}%`);
  }
  return filters.join(",");
}
