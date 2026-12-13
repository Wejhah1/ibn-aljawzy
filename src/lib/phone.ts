import { toEnglishDigits } from "./text";

/** يستخرج آخر 9 أرقام من رقم جوال لمطابقة مرنة بغض النظر عن رمز الدولة أو الصفر الأمامي */
export function lastDigits(phone: string, count = 9): string {
  const digits = toEnglishDigits(phone).replace(/\D/g, "");
  return digits.slice(-count);
}

const SAUDI_MOBILE = /^(?:00966|\+?966|0)?(5\d{8})$/;

export interface ParsedPhones {
  /** الأرقام السعودية بالصيغة الموحّدة 05XXXXXXXX (الأول هو الأساسي) */
  phones: string[];
  /** رقم غير سعودي محفوظ كما هو (أرقام فقط) إن لم يوجد رقم سعودي */
  foreign: string | null;
  /** أجزاء لم يمكن فهمها */
  leftover: string;
}

/**
 * يقرأ خانة جوال قد تحوي: أرقاماً هندية، مسافات داخل الرقم (057 939 9859)،
 * رقماً بلا صفر (553539203)، رمز دولة (966/00966/+966)، أو رقمين في نفس الخانة.
 */
export function parsePhones(raw: unknown): ParsedPhones {
  const text = toEnglishDigits(String(raw ?? "")).trim();
  const result: ParsedPhones = { phones: [], foreign: null, leftover: "" };
  if (!text) return result;

  // نقسم على أي فاصل غير رقمي، ثم نعيد تجميع الأجزاء المتتالية حتى تكوّن رقماً كاملاً
  const tokens = text.split(/[^\d+]+/).filter(Boolean);
  let buffer = "";
  for (const token of tokens) {
    buffer += token;
    const m = buffer.match(SAUDI_MOBILE);
    if (m) {
      result.phones.push("0" + m[1]);
      buffer = "";
    } else if (buffer.replace(/\D/g, "").length > 14) {
      // تجاوزنا طول أي رقم ممكن — نعتبر ما سبق مخلفات ونبدأ من هذا الجزء
      result.leftover += (result.leftover ? " " : "") + buffer.slice(0, -token.length);
      buffer = token;
      const again = buffer.match(SAUDI_MOBILE);
      if (again) {
        result.phones.push("0" + again[1]);
        buffer = "";
      }
    }
  }
  if (buffer) result.leftover += (result.leftover ? " " : "") + buffer;

  if (result.phones.length === 0) {
    const digits = text.replace(/\D/g, "");
    if (digits.length >= 8 && digits.length <= 15) {
      result.foreign = digits;
      result.leftover = "";
    }
  }
  result.phones = [...new Set(result.phones)];
  return result;
}

/** صيغة موحّدة لرقم جوال واحد (05XXXXXXXX إن كان سعودياً، وإلا الأرقام فقط) */
export function normalizePhone(raw: string): string {
  const parsed = parsePhones(raw);
  if (parsed.phones[0]) return parsed.phones[0];
  return toEnglishDigits(raw).replace(/[^\d+]/g, "");
}
