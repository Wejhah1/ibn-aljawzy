import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/lib/supabase/types";
import { isTrial, TRIAL_PREFIX } from "@/lib/trial";

/**
 * بيانات المزايا الجديدة (التسميع، الاختبار، التسجيل بالرابط، ربط المعلم بحلقته…) في جدول
 * app_settings الموجود، صف لكل سجل، فلا تحتاج أي تعديل يدوي على قاعدة البيانات.
 * الصلاحيات هي صلاحيات الجدول: فريق الإدارة فقط، ولا يقرأها الزائر.
 */
export type DocKind =
  | "tasmee" // التاريخ:الطالب
  | "plan" // الطالب: كم وجهًا عليه كل يوم
  | "makeup" // الطالب: سجل تعويضه (Ledger)
  | "day_end" // التاريخ:الحلقة
  | "exam" // current
  | "exam_result" // تاريخ الاختبار:الطالب
  | "registration" // current
  | "application" // معرّف الطلب
  | "student_extra" // الطالب
  | "teacher" // حساب المعلم ← حلقته
  | "rules" // points | reports
  | "season" // الموسم: إنهاؤه، وما يُنقل إليه حين يبدأ (SeasonMark)
  | "leave" // التاريخ:الطالب
  | "photo" // معرّف الصورة، انظر api/photo
  | "otp" // رموز التحقق، انظر otp.ts
  | "whatsapp"; // main، ربط واتساب التجربة

type Db = SupabaseClient<Database>;
const PAGE = 1000;

const category = (kind: DocKind) => `${isTrial() ? TRIAL_PREFIX : ""}site:${kind}`;

export async function getDoc<T>(db: Db, kind: DocKind, key: string): Promise<T | null> {
  const { data, error } = await db.from("app_settings").select("value").eq("category", category(kind)).eq("key", key).maybeSingle();
  if (error) throw new Error(error.message);
  return (data?.value as T | undefined) ?? null;
}

/** كل السجلات التي يقع مفتاحها بين from و to (أو يبدأ بـ prefix). المفاتيح تبدأ بالتاريخ فتُرتَّب زمنيًا. */
export async function listDocs<T>(
  db: Db,
  kind: DocKind,
  range: { key?: string; prefix?: string; suffix?: string; from?: string; to?: string } = {}
): Promise<{ key: string; value: T; updatedAt: string }[]> {
  const out: { key: string; value: T; updatedAt: string }[] = [];
  for (let at = 0; ; at += PAGE) {
    let q = db.from("app_settings").select("key, value, updated_at").eq("category", category(kind)).order("key");
    if (range.key) q = q.eq("key", range.key);
    if (range.prefix) q = q.gte("key", range.prefix).lt("key", `${range.prefix}\uffff`);
    if (range.suffix) q = q.like("key", `%${range.suffix}`);
    if (range.from) q = q.gte("key", range.from);
    if (range.to) q = q.lt("key", `${range.to}\uffff`);
    const { data, error } = await q.range(at, at + PAGE - 1);
    if (error) throw new Error(error.message);
    out.push(...(data ?? []).map((d) => ({ key: d.key, value: d.value as T, updatedAt: d.updated_at })));
    if ((data?.length ?? 0) < PAGE) return out;
  }
}

export async function putDocs(db: Db, kind: DocKind, docs: { key: string; value: unknown }[]) {
  if (docs.length === 0) return;
  const { error } = await db.from("app_settings").upsert(
    docs.map((d) => ({ category: category(kind), key: d.key, value: d.value as Json, updated_at: new Date().toISOString() })),
    { onConflict: "category,key" }
  );
  if (error) throw new Error(error.message);
}

export const putDoc = (db: Db, kind: DocKind, key: string, value: unknown) => putDocs(db, kind, [{ key, value }]);

/** يضيف سجلًا جديدًا فقط. false إن كان المفتاح موجودًا. */
export async function addDoc(db: Db, kind: DocKind, key: string, value: unknown): Promise<boolean> {
  const { error } = await db.from("app_settings").insert({ category: category(kind), key, value: value as Json });
  if (error && error.code !== "23505") throw new Error(error.message);
  return !error;
}

export async function deleteDoc(db: Db, kind: DocKind, key: string) {
  const { error } = await db.from("app_settings").delete().eq("category", category(kind)).eq("key", key);
  if (error) throw new Error(error.message);
}
