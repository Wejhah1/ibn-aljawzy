"use server";

import { randomUUID } from "node:crypto";
import { cookies } from "next/headers";
import { createAdminClient } from "@/lib/supabase/admin";
import { listDocs, putDoc } from "@/lib/docs";
import { getOpenRegistration, type Application } from "@/lib/registration";
import { checkCode, isJoinProof, JOIN_COOKIE, joinProof, otpOn, sendCode } from "@/lib/otp";
import { AGES, MEMORIZED } from "@/lib/registration-options";

const MOBILE = /^05\d{8}$/;

/** يرسل رمز التأكد إلى جوال ولي الأمر. ready: لا حاجة إلى رمز، فأرسل الطلب. */
export async function askCodeAction(token: string, phone: string): Promise<{ ready?: boolean; sent?: boolean; sms?: boolean; note?: string }> {
  if (!otpOn()) return { ready: true };
  if (!MOBILE.test(String(phone))) return { note: "رقم الجوال عشرة أرقام ويبدأ بـ 05" };
  if (isJoinProof((await cookies()).get(JOIN_COOKIE)?.value, phone)) return { ready: true };
  const r = await getOpenRegistration(createAdminClient());
  if (r?.token !== token) return { note: "أُغلق التسجيل قبل قليل" };
  return sendCode("join", phone);
}

/** طلب تسجيل من رابط عام: لا يقبل إلا رمزًا مفتوحًا الآن، ولا يعيد أي بيانات */
export async function applyAction(token: string, f: { name: string; age: number; memorized: string; phone: string; circle?: string; code?: string }): Promise<{ error?: string }> {
  const name = String(f.name ?? "").replace(/[\u0000-\u001f<>]/g, "").replace(/\s+/g, " ").trim();
  const phone = String(f.phone ?? "");
  if (name.length < 3 || name.length > 60 || !name.includes(" ")) return { error: "اكتب الاسم واسم العائلة" };
  if (!AGES.includes(f.age)) return { error: "اختر العمر" };
  if (!(MEMORIZED as readonly string[]).includes(f.memorized)) return { error: "اختر مقدار الحفظ" };
  if (!MOBILE.test(phone)) return { error: "رقم الجوال عشرة أرقام ويبدأ بـ 05" };
  try {
    const db = createAdminClient();
    const r = await getOpenRegistration(db);
    if (!r || r.token !== token) return { error: "أُغلق التسجيل قبل قليل" };
    const wants = r.choose ? r.circles.find((c) => c.id === f.circle) : undefined;
    if (r.choose && !wants) return { error: "اختر الحلقة" };
    const mine = (await listDocs<Application>(db, "application", { prefix: `${token}:` })).filter((a) => a.value.phone === phone);
    if (mine.some((a) => a.value.name === name)) return {};
    if (mine.length >= 5) return { error: "وصلتنا طلباتك، وسنرد عليك" };
    let verified = otpOn() && isJoinProof((await cookies()).get(JOIN_COOKIE)?.value, phone);
    if (otpOn() && !verified && f.code) {
      const c = await checkCode(["join"], phone, String(f.code));
      if (!c.ok) return { error: c.error };
      verified = true;
      (await cookies()).set(JOIN_COOKIE, joinProof(phone), { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", maxAge: 3600, path: "/join" });
    }
    const doc: Application = { token, name, age: f.age, memorized: f.memorized, phone, at: new Date().toISOString(), status: "new", ...(wants && { wants: { id: wants.id, name: wants.name } }), ...(otpOn() && { verified }) };
    await putDoc(db, "application", `${token}:${randomUUID()}`, doc);
    return {};
  } catch {
    return { error: "لم يصل الطلب، جرّب مرة أخرى" };
  }
}
