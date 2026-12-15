/**
 * قراءة وتنظيف بيانات الطلاب القادمة من Excel / Google Forms.
 * ملف «نقي» بلا اعتماديات: يعمل في المتصفح (للمعاينة) وعلى الخادم (لإعادة التحقق قبل الحفظ).
 * كل دوال التنظيف هنا متطابقة القيمة عند إعادة تطبيقها (idempotent)، لذا يعيد الخادم تشغيلها بأمان.
 */

import { arabicKey, cleanText, composeFullName, toEnglishDigits } from "./text";
import { parsePhones } from "./phone";

// ---------------------------------------------------------------------------
// الأنواع
// ---------------------------------------------------------------------------

export type IdType = "national_id" | "iqama" | "passport" | "border_number";

export const ID_TYPE_LABELS: Record<IdType, string> = {
  national_id: "هوية وطنية",
  iqama: "إقامة",
  passport: "جواز سفر",
  border_number: "رقم حدود",
};

export type FieldKey =
  | "code"
  | "submitted_at"
  | "first_name"
  | "father_name"
  | "family_name"
  | "full_name"
  | "nationality"
  | "id_type"
  | "national_id"
  | "guardian_phone"
  | "birth_date"
  | "circle_name"
  | "group_name"
  | "guardian_name"
  | "guardian_relation"
  | "personal_number"
  | "address"
  | "notes";

export const FIELD_LABELS: Record<FieldKey, string> = {
  code: "الكود",
  submitted_at: "وقت التسجيل",
  first_name: "الاسم الأول",
  father_name: "الاسم الثاني",
  family_name: "اسم العائلة",
  full_name: "الاسم الكامل",
  nationality: "الجنسية",
  id_type: "نوع الهوية",
  national_id: "رقم الهوية",
  guardian_phone: "جوال ولي الأمر",
  birth_date: "تاريخ الميلاد",
  circle_name: "الحلقة",
  group_name: "المجموعة",
  guardian_name: "اسم ولي الأمر",
  guardian_relation: "صلة القرابة",
  personal_number: "الرقم الشخصي",
  address: "العنوان",
  notes: "ملاحظات",
};

/** صف خام كما قُرئ من الملف (كل القيم نصوص) */
export type RawStudentRow = Partial<Record<FieldKey, string>> & { sourceRow: number };

export interface RowIssue {
  level: "error" | "warning" | "info";
  field?: FieldKey;
  message: string;
}

export interface NormalizedStudent {
  code: string | null;
  first_name: string | null;
  father_name: string | null;
  family_name: string | null;
  full_name: string;
  nationality: string | null;
  id_type: IdType;
  national_id: string | null;
  guardian_phone: string;
  birth_date: string | null;
  circle_name: string | null;
  group_name: string | null;
  guardian_name: string | null;
  guardian_relation: string | null;
  personal_number: string | null;
  address: string | null;
  notes: string | null;
}

export interface NormalizedRow {
  sourceRow: number;
  submittedAt: number | null;
  data: NormalizedStudent;
  issues: RowIssue[];
}

export type RowStatus = "ready" | "warning" | "error" | "duplicate";

export interface AnalyzedRow extends NormalizedRow {
  status: RowStatus;
  /** مفتاح التكرار: الاسم + الجوال */
  dedupeKey: string;
  /** قيم أُكملت من إدخالات أخرى لنفس الطالب — تُضاف إلى الصف الخام قبل إرساله للخادم */
  rawPatch?: Partial<RawStudentRow>;
}

export type ImportMode = "new" | "update";

// ---------------------------------------------------------------------------
// التعرّف على الأعمدة
// ---------------------------------------------------------------------------

type HeaderRule = { key: FieldKey; exact?: string[]; includes?: string[] };

// الترتيب مهم: «رقم جوال ولي الأمر» يجب أن يُطابَق كجوال قبل «اسم ولي الأمر»
const HEADER_RULES: HeaderRule[] = [
  { key: "code", exact: ["كود", "الكود", "code", "كودالطالب", "رقمالطالب"] },
  { key: "submitted_at", includes: ["timestamp", "طابعزمني", "الطابعالزمني", "وقتالتسجيل", "تاريخالتسجيل"] },
  { key: "id_type", includes: ["نوعالهويه", "نوعالوثيقه"] },
  { key: "personal_number", includes: ["الرقمالشخصي"] },
  { key: "guardian_phone", includes: ["جوال", "هاتف", "موبايل", "رقمالتواصل", "phone", "mobile"] },
  { key: "national_id", includes: ["هويه", "اقامه", "جواز", "سجلمدني", "nationalid", "iqama"] },
  { key: "guardian_relation", includes: ["صلهالقرابه", "القرابه", "صله"] },
  { key: "guardian_name", includes: ["وليالامر", "اسمالولي"] },
  { key: "birth_date", includes: ["ميلاد", "birth"] },
  { key: "first_name", includes: ["الاسمالاول", "firstname"] },
  { key: "father_name", includes: ["الاسمالثاني", "اسمالاب", "الاسمالاوسط", "secondname"] },
  { key: "family_name", includes: ["العائله", "اللقب", "familyname", "lastname"] },
  {
    key: "full_name",
    exact: ["الاسم", "name", "الاسمالكامل", "اسمالطالب", "الاسمالثلاثي", "الاسمالرباعي", "اسمالطالبالكامل"],
  },
  { key: "nationality", includes: ["جنسيه", "nationality"] },
  { key: "circle_name", includes: ["حلقه", "circle"] },
  { key: "group_name", includes: ["مجموعه", "group"] },
  { key: "address", includes: ["عنوان", "السكن", "الحي", "address"] },
  { key: "notes", includes: ["ملاحظ", "notes"] },
];

export function matchHeader(header: unknown): FieldKey | null {
  // نحذف ما بين الأقواس: «تاريخ الميلاد (للطالب)» ← «تاريخ الميلاد»
  const k = arabicKey(String(header ?? "").replace(/\(.*?\)/g, ""));
  if (!k) return null;
  for (const rule of HEADER_RULES) {
    // الأنماط نفسها تمر بنفس التطبيع (مثلاً «العائلة» ← «العايله»)
    if (rule.exact?.some((p) => arabicKey(p) === k)) return rule.key;
    if (rule.includes?.some((p) => k.includes(arabicKey(p)))) return rule.key;
  }
  return null;
}

export interface SheetCandidate {
  name: string;
  headerRowIndex: number;
  columns: (FieldKey | null)[];
  recognized: FieldKey[];
  dataRows: number;
  score: number;
}

/** يبحث في أول 15 صفاً عن صف العناوين ويقيّم الورقة: هل تشبه ورقة طلاب؟ */
export function inspectSheet(name: string, aoa: unknown[][]): SheetCandidate {
  let best: SheetCandidate = { name, headerRowIndex: -1, columns: [], recognized: [], dataRows: 0, score: 0 };
  for (let r = 0; r < Math.min(15, aoa.length); r++) {
    const columns = (aoa[r] ?? []).map(matchHeader);
    const recognized = [...new Set(columns.filter((c): c is FieldKey => c !== null))];
    // الأعمدة المكررة: نعتمد أول ظهور فقط
    const seen = new Set<FieldKey>();
    const deduped = columns.map((c) => (c && !seen.has(c) ? (seen.add(c), c) : null));
    const hasName = recognized.some((c) => ["first_name", "full_name"].includes(c));
    let score = recognized.length + (hasName ? 3 : 0) + (recognized.includes("guardian_phone") ? 2 : 0);
    if (recognized.includes("circle_name")) score += 2;
    if (/طلاب|طالب|student/i.test(name)) score += 5;
    if (/معلم|مدرس|teacher|روابط|links/i.test(name)) score -= 6;
    // ملف تحديث قد يحوي «الكود» وبعض الأعمدة فقط بلا اسم
    const usable = hasName || (recognized.includes("code") && recognized.length >= 2);
    if (usable && score > best.score) {
      const dataRows = aoa.slice(r + 1).filter((row) => (row ?? []).some((c) => cleanText(c) !== "")).length;
      best = { name, headerRowIndex: r, columns: deduped, recognized, dataRows, score };
    }
  }
  return best;
}

/** يحوّل قيمة خلية إلى نص دون فقدان الأصفار البادئة أو تحويل الأرقام الطويلة إلى صيغة أسية */
function cellToString(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "number") {
    return Number.isInteger(value) ? value.toFixed(0) : String(value);
  }
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return "";
    return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, "0")}-${String(value.getDate()).padStart(2, "0")}`;
  }
  return String(value);
}

export function extractRawRows(aoa: unknown[][], candidate: SheetCandidate): RawStudentRow[] {
  const rows: RawStudentRow[] = [];
  for (let r = candidate.headerRowIndex + 1; r < aoa.length; r++) {
    const cells = aoa[r] ?? [];
    if (!cells.some((c) => cleanText(c) !== "")) continue;
    const row: RawStudentRow = { sourceRow: r + 1 };
    candidate.columns.forEach((key, i) => {
      if (!key) return;
      const v = cellToString(cells[i]);
      if (v.trim() !== "") row[key] = v;
    });
    rows.push(row);
  }
  return rows;
}

// ---------------------------------------------------------------------------
// التواريخ (سيريال Excel، نص ميلادي، نص هجري)
// ---------------------------------------------------------------------------

const DAY_MS = 86_400_000;
const EXCEL_EPOCH = Date.UTC(1899, 11, 30);

function isoFromUtc(ms: number): string {
  const d = new Date(ms);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`;
}

function validYmd(y: number, m: number, d: number): boolean {
  if (m < 1 || m > 12 || d < 1 || d > 31) return false;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

let hijriFormatter: Intl.DateTimeFormat | null | undefined;
function getHijriFormatter(): Intl.DateTimeFormat | null {
  if (hijriFormatter !== undefined) return hijriFormatter;
  try {
    hijriFormatter = new Intl.DateTimeFormat("en-u-ca-islamic-umalqura-nu-latn", {
      timeZone: "UTC",
      year: "numeric",
      month: "numeric",
      day: "numeric",
    });
  } catch {
    hijriFormatter = null;
  }
  return hijriFormatter;
}

/** تحويل تاريخ هجري (أم القرى) إلى ميلادي بالبحث حول تقدير تقريبي */
export function hijriToGregorian(y: number, m: number, d: number): string | null {
  const fmt = getHijriFormatter();
  if (!fmt || m < 1 || m > 12 || d < 1 || d > 30) return null;
  // 16 يوليو 622م = 1 محرم 1هـ تقريباً، السنة الهجرية ≈ 354.367 يوماً
  const estimate = Date.UTC(622, 6, 16) + ((y - 1) * 354.367 + (m - 1) * 29.53 + (d - 1)) * DAY_MS;
  for (let offset = 0; offset <= 45; offset++) {
    for (const sign of offset === 0 ? [1] : [1, -1]) {
      const ms = estimate + sign * offset * DAY_MS;
      const parts = fmt.formatToParts(new Date(ms));
      const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
      if (get("year") === y && get("month") === m && get("day") === d) return isoFromUtc(ms);
    }
  }
  return null;
}

/** يحاول فهم التاريخ بأي صيغة شائعة ويعيده YYYY-MM-DD، أو null */
export function parseDateValue(raw: string | undefined): { iso: string | null; hijri: boolean } {
  const s = cleanText(raw);
  if (!s) return { iso: null, hijri: false };

  // رقم تسلسلي من Excel (مثل 40743 أو 46362.87)
  if (/^\d{4,5}(\.\d+)?$/.test(s)) {
    const n = Number(s);
    if (n > 1000 && n < 80000) return { iso: isoFromUtc(EXCEL_EPOCH + Math.floor(n) * DAY_MS), hijri: false };
  }

  const hijriHint = /هـ|ه$|هجري/.test(s);
  const nums = s.match(/\d+/g)?.map(Number) ?? [];
  if (nums.length < 3) return { iso: null, hijri: false };

  let y: number, m: number, d: number;
  if (nums[0] > 31) [y, m, d] = nums; // YYYY/MM/DD
  else if (nums[2] > 31) [d, m, y] = nums; // DD/MM/YYYY
  else return { iso: null, hijri: false };

  // سنة هجرية (1300–1500) أو مكتوب «هـ»
  if (hijriHint || (y >= 1300 && y <= 1500)) {
    return { iso: hijriToGregorian(y, m, d), hijri: true };
  }
  if (!validYmd(y, m, d)) {
    // ربما كُتب الشهر قبل اليوم (MM/DD/YYYY)
    if (validYmd(y, d, m)) return { iso: `${y}-${String(d).padStart(2, "0")}-${String(m).padStart(2, "0")}`, hijri: false };
    return { iso: null, hijri: false };
  }
  return { iso: `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`, hijri: false };
}

// ---------------------------------------------------------------------------
// رقم الهوية
// ---------------------------------------------------------------------------

export interface ParsedId {
  id: string | null;
  type: IdType | null;
  /** نص لم يُفهم كرقم هوية (يُحفظ في الملاحظات بدل ضياعه) */
  text: string | null;
}

/** يستنتج نوع الوثيقة من الرقم: 1 هوية وطنية، 2 إقامة، 3/4 رقم حدود، أحرف = جواز */
export function parseNationalId(raw: string | undefined, hint?: string): ParsedId {
  const s = cleanText(raw);
  if (!s) return { id: null, type: null, text: null };

  const hintKey = arabicKey(`${hint ?? ""} ${s}`);
  let hintType: IdType | null = null;
  if (/حدود|زياره/.test(hintKey)) hintType = "border_number";
  else if (/جواز|passport/.test(hintKey)) hintType = "passport";
  else if (/اقامه|iqama/.test(hintKey)) hintType = "iqama";
  else if (/هويه|وطنيه|سجلمدني/.test(hintKey)) hintType = "national_id";

  // نزيل الكلمات العربية ونُبقي الأحرف اللاتينية والأرقام فقط
  const compact = s.replace(/[^\dA-Za-z]/g, "").toUpperCase();
  if (!/\d{4,}/.test(compact)) {
    // «لا يوجد»، «شهادة»، اسم مكتوب مكان الرقم...
    return { id: null, type: null, text: s };
  }

  if (/[A-Z]/.test(compact)) return { id: compact, type: hintType ?? "passport", text: null };

  if (/^\d{10}$/.test(compact)) {
    const first = compact[0];
    const byDigit: IdType | null =
      first === "1" ? "national_id" : first === "2" ? "iqama" : first === "3" || first === "4" ? "border_number" : null;
    return { id: compact, type: hintType ?? byDigit ?? "iqama", text: null };
  }
  // أطوال أخرى غالباً أرقام جوازات (سوريا ونحوها)
  return { id: compact, type: hintType ?? "passport", text: null };
}

const ID_TYPE_INPUT: Record<string, IdType> = {
  هويه: "national_id",
  هويهوطنيه: "national_id",
  وطنيه: "national_id",
  اقامه: "iqama",
  جواز: "passport",
  جوازسفر: "passport",
  حدود: "border_number",
  رقمحدود: "border_number",
  national_id: "national_id",
  iqama: "iqama",
  passport: "passport",
  border_number: "border_number",
};

// ---------------------------------------------------------------------------
// تنظيف صف واحد
// ---------------------------------------------------------------------------

const SAUDI_MOBILE_ONLY = /^0?5\d{8}$/;

function clean(value: string | undefined): string | null {
  const v = cleanText(value);
  return v || null;
}

export function normalizeCode(raw: string | undefined): string | null {
  const digits = toEnglishDigits(String(raw ?? "")).replace(/\D/g, "");
  if (!digits || digits.length > 3) return digits || null;
  return digits.padStart(3, "0");
}

export function normalizeStudentRow(
  raw: RawStudentRow,
  opts: { mode: ImportMode; today?: Date } = { mode: "new" }
): NormalizedRow {
  const issues: RowIssue[] = [];
  const notes: string[] = [];
  const today = opts.today ?? new Date();

  // --- الاسم ---
  const first = clean(raw.first_name);
  const father = clean(raw.father_name);
  const family = clean(raw.family_name);
  const hasParts = Boolean(first || father || family);
  const fullName = hasParts ? composeFullName(first, father, family) : cleanText(raw.full_name);
  // في وضع التحديث الاسم الفارغ يعني «لا تغيّر الاسم»
  if (!fullName && opts.mode === "new") issues.push({ level: "error", field: "full_name", message: "اسم الطالب فارغ" });
  else if (hasParts && (!first || !family)) {
    issues.push({ level: "warning", field: "full_name", message: "الاسم ناقص (الأول أو العائلة فارغ)" });
  }

  // --- الجوال والهوية (مع كشف تبديل العمودين) ---
  let phoneRaw = raw.guardian_phone;
  let idRaw = raw.national_id;
  const phoneProbe = parsePhones(phoneRaw);
  const idCompact = toEnglishDigits(String(idRaw ?? "")).replace(/\D/g, "");
  const phoneDigits = toEnglishDigits(String(phoneRaw ?? "")).replace(/\D/g, "");
  if (
    phoneProbe.phones.length === 0 &&
    SAUDI_MOBILE_ONLY.test(idCompact) &&
    /^[1-4]\d{9}$/.test(phoneDigits)
  ) {
    [phoneRaw, idRaw] = [idRaw, phoneRaw];
    issues.push({ level: "warning", message: "عمودا الهوية والجوال كانا مقلوبين — تم تصحيحهما تلقائياً" });
  }

  const phones = parsePhones(phoneRaw);
  let guardianPhone = "";
  const phoneProvided = cleanText(phoneRaw) !== "";
  if (phones.phones.length > 0) {
    guardianPhone = phones.phones[0];
    if (phones.phones.length > 1) {
      notes.push(`جوال إضافي: ${phones.phones.slice(1).join("، ")}`);
      issues.push({ level: "info", field: "guardian_phone", message: "يوجد أكثر من رقم — اعتُمد الأول والبقية في الملاحظات" });
    }
    if (phones.leftover) {
      issues.push({ level: "warning", field: "guardian_phone", message: `جزء غير مفهوم في الجوال: ${phones.leftover}` });
    }
  } else if (phoneProvided) {
    issues.push({
      level: opts.mode === "new" ? "error" : "warning",
      field: "guardian_phone",
      message: `رقم الجوال غير صحيح: ${cleanText(phoneRaw)}`,
    });
  } else if (opts.mode === "new") {
    issues.push({ level: "error", field: "guardian_phone", message: "جوال ولي الأمر فارغ" });
  }
  if (phones.phones.length === 0 && phones.foreign && phoneProvided) {
    // رقم غير سعودي: نحفظه في الملاحظات حتى لا يضيع، ويبقى الصف بحاجة لتصحيح الجوال
    notes.push(`جوال (غير سعودي): ${phones.foreign}`);
  }

  // --- الهوية (اختيارية) ---
  const idTypeInput = raw.id_type ? ID_TYPE_INPUT[arabicKey(raw.id_type)] : undefined;
  const parsedId = parseNationalId(idRaw, raw.id_type);
  if (parsedId.text) {
    notes.push(`الهوية: ${parsedId.text}`);
    issues.push({ level: "warning", field: "national_id", message: `رقم الهوية غير مفهوم: «${parsedId.text}» — حُفظ في الملاحظات` });
  }
  const idType: IdType = idTypeInput ?? parsedId.type ?? "iqama";
  if (parsedId.id && /^\d+$/.test(parsedId.id) && parsedId.id.length !== 10 && idType !== "passport") {
    issues.push({ level: "warning", field: "national_id", message: `رقم الهوية ليس 10 أرقام (${parsedId.id.length})` });
  }

  // --- تاريخ الميلاد ---
  let birthDate: string | null = null;
  if (raw.birth_date && cleanText(raw.birth_date)) {
    const parsed = parseDateValue(raw.birth_date);
    if (!parsed.iso) {
      issues.push({ level: "warning", field: "birth_date", message: `تاريخ الميلاد غير مفهوم: ${cleanText(raw.birth_date)}` });
    } else {
      const birth = new Date(parsed.iso + "T00:00:00Z");
      const ageYears = (today.getTime() - birth.getTime()) / (365.25 * DAY_MS);
      if (ageYears < 3 || ageYears > 80) {
        issues.push({
          level: "warning",
          field: "birth_date",
          message: `تاريخ الميلاد غير منطقي (${parsed.iso}) — تُرك فارغاً`,
        });
      } else {
        birthDate = parsed.iso;
        if (parsed.hijri) issues.push({ level: "info", field: "birth_date", message: `حُوّل من الهجري إلى ${parsed.iso}` });
      }
    }
  }

  // --- الكود (وضع التحديث) ---
  const code = normalizeCode(raw.code);
  if (opts.mode === "update" && !code) {
    issues.push({ level: "error", field: "code", message: "الكود فارغ — مطلوب في وضع التحديث" });
  } else if (opts.mode === "update" && code && code.length !== 3) {
    issues.push({ level: "error", field: "code", message: `الكود غير صحيح: ${code}` });
  }

  const extraNotes = clean(raw.notes);
  const allNotes = [extraNotes, ...notes].filter(Boolean).join(" — ") || null;

  const submittedRaw = cleanText(raw.submitted_at);
  const submittedAt = submittedRaw && /^\d+(\.\d+)?$/.test(submittedRaw) ? Number(submittedRaw) : submittedRaw ? Date.parse(submittedRaw) || null : null;

  return {
    sourceRow: raw.sourceRow,
    submittedAt,
    issues,
    data: {
      code,
      first_name: hasParts ? first : null,
      father_name: hasParts ? father : null,
      family_name: hasParts ? family : null,
      full_name: fullName,
      nationality: clean(raw.nationality),
      id_type: idType,
      national_id: parsedId.id,
      guardian_phone: guardianPhone,
      birth_date: birthDate,
      circle_name: clean(raw.circle_name),
      group_name: clean(raw.group_name),
      guardian_name: clean(raw.guardian_name),
      guardian_relation: clean(raw.guardian_relation),
      personal_number: clean(raw.personal_number),
      address: clean(raw.address),
      notes: allNotes,
    },
  };
}

// ---------------------------------------------------------------------------
// تحليل الملف كاملاً: التكرار والتنبيهات المتقاطعة
// ---------------------------------------------------------------------------

export function studentDedupeKey(fullName: string, phone: string): string {
  return `${arabicKey(fullName)}|${phone.replace(/\D/g, "").slice(-9)}`;
}

function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  const dp = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = dp[j];
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = tmp;
    }
  }
  return dp[b.length];
}

const firstWord = (s: string | null | undefined) => arabicKey(cleanText(s).split(" ")[0] ?? "");

/**
 * نفس الطالب مسجّلاً أكثر من مرة بصيغ مختلفة (مثل «رمضان حسين خلف» و«رمضان حسين حسين الخلف»):
 * الاسم الأول واسم الأب متطابقان، ونفس الجوال أو نفس رقم الهوية. الإخوة لا يتشاركون الاسم الأول،
 * فهذه المطابقة آمنة. نُبقي الإدخال الأحدث ونكمّل ناقصه من الإدخالات الأقدم.
 */
function mergeSameStudent(rows: AnalyzedRow[]) {
  const phone9 = (p: string) => p.replace(/\D/g, "").slice(-9);
  const parent = rows.map((_, i) => i);
  const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  for (let i = 0; i < rows.length; i++) {
    for (let j = i + 1; j < rows.length; j++) {
      const a = rows[i].data;
      const b = rows[j].data;
      const nameA = a.full_name.split(" ");
      const nameB = b.full_name.split(" ");
      if (firstWord(nameA[0]) !== firstWord(nameB[0])) continue;
      if (nameA[1] && nameB[1] && firstWord(nameA[1]) !== firstWord(nameB[1])) continue;
      const samePhone = !!a.guardian_phone && phone9(a.guardian_phone) === phone9(b.guardian_phone);
      const sameId = !!a.national_id && a.national_id === b.national_id;
      if (!samePhone && !sameId) continue;
      if (a.birth_date && b.birth_date && a.birth_date !== b.birth_date && !sameId) continue;
      parent[find(i)] = find(j);
    }
  }
  const clusters = new Map<number, AnalyzedRow[]>();
  rows.forEach((r, i) => clusters.set(find(i), [...(clusters.get(find(i)) ?? []), r]));
  for (const list of clusters.values()) {
    if (list.length < 2) continue;
    const ordered = [...list].sort((x, y) => (y.submittedAt ?? y.sourceRow) - (x.submittedAt ?? x.sourceRow));
    const keep = ordered[0];
    const extraPhones = new Set<string>();
    for (const other of ordered.slice(1)) {
      const d = keep.data;
      const o = other.data;
      const patch = (keep.rawPatch ??= { sourceRow: keep.sourceRow });
      if (!d.birth_date && o.birth_date) patch.birth_date = d.birth_date = o.birth_date;
      if (!d.national_id && o.national_id) {
        patch.national_id = d.national_id = o.national_id;
        d.id_type = o.id_type;
      }
      if (!d.nationality && o.nationality) patch.nationality = d.nationality = o.nationality;
      if (!d.circle_name && o.circle_name) patch.circle_name = d.circle_name = o.circle_name;
      if (o.guardian_phone && phone9(o.guardian_phone) !== phone9(d.guardian_phone)) extraPhones.add(o.guardian_phone);
      other.status = "duplicate";
      other.issues.push({ level: "info", message: `نفس طالب الصف ${keep.sourceRow} بصيغة أخرى — اعتُمد الإدخال الأحدث` });
    }
    if (extraPhones.size) {
      const note = `جوال آخر: ${[...extraPhones].join("، ")}`;
      keep.data.notes = keep.data.notes ? `${keep.data.notes} — ${note}` : note;
      (keep.rawPatch ??= { sourceRow: keep.sourceRow }).notes = note; // يُلحق بملاحظات الصف الخام
    }
    keep.issues.push({
      level: "info",
      message: `سُجّل ${list.length} مرات بصيغ مختلفة (الصفوف ${list.map((x) => x.sourceRow).join("، ")}) — دُمجت في هذا الإدخال`,
    });
  }
}

export function analyzeRows(rows: NormalizedRow[], mode: ImportMode): AnalyzedRow[] {
  const analyzed: AnalyzedRow[] = rows.map((r) => ({
    ...r,
    issues: [...r.issues],
    status: "ready",
    dedupeKey: mode === "update" ? `code:${r.data.code}` : studentDedupeKey(r.data.full_name, r.data.guardian_phone),
  }));

  // 1) التكرار التام: نُبقي الإدخال الأحدث (آخر تسجيل في النموذج غالباً هو المصحَّح)
  const groups = new Map<string, AnalyzedRow[]>();
  for (const r of analyzed) {
    if (r.issues.some((i) => i.level === "error")) continue;
    const list = groups.get(r.dedupeKey) ?? [];
    list.push(r);
    groups.set(r.dedupeKey, list);
  }
  for (const list of groups.values()) {
    if (list.length < 2) continue;
    const keep = list.reduce((a, b) => ((b.submittedAt ?? b.sourceRow) >= (a.submittedAt ?? a.sourceRow) ? b : a));
    for (const r of list) {
      if (r === keep) {
        r.issues.push({
          level: "info",
          message: `تكرر ${list.length} مرات (الصفوف ${list.map((x) => x.sourceRow).join("، ")}) — اعتُمد هذا الإدخال الأحدث`,
        });
      } else {
        r.status = "duplicate";
        r.issues.push({ level: "info", message: `مكرر — سيُستورد الصف ${keep.sourceRow} (الأحدث) بدلاً منه` });
      }
    }
  }

  if (mode === "new") {
    mergeSameStudent(analyzed.filter((r) => r.status !== "duplicate" && !r.issues.some((i) => i.level === "error")));
    const live = analyzed.filter((r) => r.status !== "duplicate" && !r.issues.some((i) => i.level === "error"));

    // 2) احتمال تكرار بخطأ إملائي: نفس تاريخ الميلاد واسم الأب والعائلة، والاسم الأول متقارب جداً
    for (let i = 0; i < live.length; i++) {
      for (let j = i + 1; j < live.length; j++) {
        const a = live[i].data;
        const b = live[j].data;
        if (!a.birth_date || a.birth_date !== b.birth_date) continue;
        const restA = arabicKey(`${a.father_name ?? ""}${a.family_name ?? ""}`);
        const restB = arabicKey(`${b.father_name ?? ""}${b.family_name ?? ""}`);
        if (!restA || restA !== restB) continue;
        if (levenshtein(arabicKey(a.first_name ?? a.full_name), arabicKey(b.first_name ?? b.full_name)) > 1) continue;
        live[i].issues.push({ level: "warning", message: `قد يكون نفس طالب الصف ${live[j].sourceRow} (تشابه الاسم وتاريخ الميلاد)` });
        live[j].issues.push({ level: "warning", message: `قد يكون نفس طالب الصف ${live[i].sourceRow} (تشابه الاسم وتاريخ الميلاد)` });
      }
    }

    // 3) نفس رقم الهوية لأكثر من طالب مختلف — غالباً كُتب رقم ولي الأمر بدل رقم الطالب
    const byId = new Map<string, AnalyzedRow[]>();
    for (const r of live) {
      if (!r.data.national_id) continue;
      const list = byId.get(r.data.national_id) ?? [];
      list.push(r);
      byId.set(r.data.national_id, list);
    }
    for (const list of byId.values()) {
      if (list.length < 2) continue;
      for (const r of list) {
        const others = list.filter((x) => x !== r).map((x) => x.sourceRow);
        r.issues.push({
          level: "warning",
          field: "national_id",
          message: `رقم الهوية نفسه مستخدم في الصف ${others.join("، ")} — ربما رقم ولي الأمر`,
        });
      }
    }
  }

  for (const r of analyzed) {
    if (r.status === "duplicate") continue;
    if (r.issues.some((i) => i.level === "error")) r.status = "error";
    else if (r.issues.some((i) => i.level === "warning")) r.status = "warning";
  }
  return analyzed;
}

/** الحقول التي يحملها الملف فعلاً — في وضع التحديث لا نلمس ما لم يرد في الملف */
export function presentFields(rows: RawStudentRow[]): FieldKey[] {
  const set = new Set<FieldKey>();
  for (const r of rows) for (const k of Object.keys(r)) if (k !== "sourceRow") set.add(k as FieldKey);
  return [...set];
}

/** مفتاح مطابقة أسماء الحلقات: يتجاهل «حلقة» و«الشيخ» والمسافات والهمزات */
export function circleKey(name: string): string {
  const stripped = cleanText(name)
    .split(" ")
    .filter((w) => !/^(حلقة|حلقه|الشيخ|شيخ)$/.test(w))
    .join(" ");
  return arabicKey(stripped || name);
}
