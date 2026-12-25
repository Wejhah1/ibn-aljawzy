"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { createParentToken, PARENT_COOKIE_NAME } from "@/lib/parent-session";
import { lastDigits } from "@/lib/phone";
import { checkCode, otpOn, sendCode } from "@/lib/otp";

/** جوال ولي الأمر كما هو محفوظ لدينا */
async function findGuardian(raw: string): Promise<{ phone?: string; error?: string }> {
  const phone = String(raw ?? "").trim();
  if (!phone) return { error: "الرجاء إدخال رقم الجوال." };
  const suffix = lastDigits(phone);
  if (suffix.length < 8) return { error: "رقم الجوال غير صالح." };
  const { data } = await createAdminClient().from("students").select("id, guardian_phone").ilike("guardian_phone", `%${suffix}`).order("guardian_phone");
  if (!data?.length) return { error: "لا يوجد طالب مسجّل بهذا الرقم. تأكد من الرقم أو تواصل مع إدارة البرنامج." };
  return { phone: data[0].guardian_phone };
}

async function enter(phone: string, verified: boolean): Promise<never> {
  const { token, maxAge } = createParentToken(phone, verified);
  (await cookies()).set(PARENT_COOKIE_NAME, token, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", maxAge, path: "/" });
  redirect("/portal");
}

/** يرسل الرمز، أو يدخل مباشرة ما دام الرمز غير مفعّل */
export async function startLoginAction(raw: string): Promise<{ error?: string; sent?: boolean; sms?: boolean; note?: string }> {
  const { phone, error } = await findGuardian(raw);
  if (!phone) return { error };
  if (!otpOn()) return enter(phone, false);
  return sendCode("login", phone);
}

export async function finishLoginAction(raw: string, code: string): Promise<{ error?: string }> {
  const { phone, error } = await findGuardian(raw);
  if (!phone) return { error };
  const r = await checkCode(["login", "desk"], phone, String(code ?? ""));
  if (!r.ok) return { error: r.error };
  return enter(phone, true);
}
