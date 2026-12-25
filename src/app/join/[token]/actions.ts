"use server";

import { randomUUID } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { listDocs, putDoc } from "@/lib/docs";
import { getOpenRegistration, type Application } from "@/lib/registration";
import { AGES, MEMORIZED } from "@/lib/registration-options";

/** طلب تسجيل من رابط عام: لا يقبل إلا رمزًا مفتوحًا الآن، ولا يعيد أي بيانات */
export async function applyAction(token: string, f: { name: string; age: number; memorized: string; phone: string }): Promise<{ error?: string }> {
  const name = String(f.name ?? "").replace(/[\u0000-\u001f<>]/g, "").replace(/\s+/g, " ").trim();
  const phone = String(f.phone ?? "");
  if (name.length < 3 || name.length > 60 || !name.includes(" ")) return { error: "اكتب الاسم واسم العائلة" };
  if (!AGES.includes(f.age)) return { error: "اختر العمر" };
  if (!(MEMORIZED as readonly string[]).includes(f.memorized)) return { error: "اختر مقدار الحفظ" };
  if (!/^05\d{8}$/.test(phone)) return { error: "رقم الجوال عشرة أرقام ويبدأ بـ 05" };
  try {
    const db = createAdminClient();
    const r = await getOpenRegistration(db);
    if (!r || r.token !== token) return { error: "أُغلق التسجيل قبل قليل" };
    const mine = (await listDocs<Application>(db, "application", { prefix: `${token}:` })).filter((a) => a.value.phone === phone);
    if (mine.some((a) => a.value.name === name)) return {};
    if (mine.length >= 5) return { error: "وصلتنا طلباتك، وسنرد عليك" };
    const doc: Application = { token, name, age: f.age, memorized: f.memorized, phone, at: new Date().toISOString(), status: "new" };
    await putDoc(db, "application", `${token}:${randomUUID()}`, doc);
    return {};
  } catch {
    return { error: "لم يصل الطلب، جرّب مرة أخرى" };
  }
}
