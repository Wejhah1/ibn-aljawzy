"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { accountsBlocked, createAccount, shortPassword, staffDb, TRY, type Result } from "@/lib/accounts";
import { isTrial } from "@/lib/trial";
import { MESSAGES, toSaved, type MessageKey } from "./messages";

export type Role = "admin" | "supervisor";
const okRole = (r: unknown): r is Role => r === "admin" || r === "supervisor";

// ---------- بيانات المجمع ----------
export async function saveInfoAction(o: { mosque_name: string; address: string; contact_phone: string }): Promise<Result> {
  const { db, error: no } = await staffDb();
  if (no) return { error: no };
  if (!String(o.mosque_name ?? "").trim()) return { error: "اكتب اسم المسجد" };
  const { data } = await db.auth.getUser();
  const rows = (["mosque_name", "address", "contact_phone"] as const).map((key) => ({ category: "program_info", key, value: String(o[key] ?? "").trim().slice(0, 200), updated_by: data.user?.id }));
  const { error } = await db.from("app_settings").upsert(rows, { onConflict: "category,key" });
  if (error) return { error: TRY };
  revalidatePath("/", "layout");
  return {};
}

// ---------- نصوص الرسائل ----------
export async function saveMessageAction(key: MessageKey, text: string): Promise<Result> {
  if (!Object.hasOwn(MESSAGES, key)) return { error: "رسالة غير معروفة" };
  const { body, bad } = toSaved(String(text ?? "").trim(), key);
  if (!body) return { error: "اكتب نص الرسالة" };
  if (body.length > 1000) return { error: "الرسالة طويلة، اختصرها" };
  if (bad) return { error: `الموقع لا يعرف ${bad}، فاختر من الكلمات تحت النص` };
  const { db, error: no } = await staffDb();
  if (no) return { error: no };
  const { data: me } = await db.auth.getUser();
  const { data, error } = await db.from("whatsapp_templates").update({ body, updated_by: me.user?.id }).in("context", [...MESSAGES[key].contexts]).select("id");
  if (error || !data?.length) return { error: TRY };
  revalidatePath("/admin", "layout");
  return {};
}

// ---------- حسابات الإدارة ----------
export async function createStaffAction(o: { name: string; username: string; password: string; role: Role }): Promise<Result> {
  const no = await accountsBlocked();
  if (no) return { error: no };
  if (!okRole(o.role)) return { error: "اختر الصلاحية" };
  const r = await createAccount(o, async (db, id) => !(await db.from("profiles").update({ role: o.role }).eq("id", id)).error);
  revalidatePath("/admin/settings");
  return r;
}

/** لا يغيّر المدير حسابه هو من هنا، فيبقى للمجمع مدير واحد على الأقل */
async function blocked(id: string) {
  const no = await accountsBlocked();
  if (no) return no;
  const { data } = await (await createClient()).auth.getUser();
  return !data.user || data.user.id === id ? "لا يمكنك تغيير حسابك من هنا" : null;
}

export async function setRoleAction(id: string, role: Role): Promise<Result> {
  const no = okRole(role) ? await blocked(id) : "اختر الصلاحية";
  if (no) return { error: no };
  const { error } = await createAdminClient().from("profiles").update({ role }).eq("id", id);
  revalidatePath("/admin/settings");
  return error ? { error: TRY } : {};
}

export async function setActiveAction(id: string, on: boolean): Promise<Result> {
  const no = await blocked(id);
  if (no) return { error: no };
  const { error } = await createAdminClient().from("profiles").update({ is_active: on }).eq("id", id);
  revalidatePath("/admin/settings");
  return error ? { error: TRY } : {};
}

export async function resetPasswordAction(id: string, password: string): Promise<Result> {
  const no = shortPassword(password) ?? (await blocked(id));
  if (no) return { error: no };
  const { error } = await createAdminClient().auth.admin.updateUserById(id, { password });
  return error ? { error: "لم تتغيّر، جرّب مرة أخرى" } : {};
}

// ---------- حسابي ----------
export async function changePasswordAction(password: string): Promise<Result> {
  const short = shortPassword(password);
  if (short) return { error: short };
  if (isTrial()) return { error: "كلمة المرور تُغيَّر من الموقع الرسمي، لا من نسخة التجربة" };
  const { error } = await (await createClient()).auth.updateUser({ password });
  if (!error) return {};
  return { error: error.code === "same_password" ? "هذه كلمة مرورك الحالية، اكتب غيرها" : error.code === "weak_password" ? "كلمة المرور سهلة، اختر أقوى منها" : "لم تتغيّر، جرّب مرة أخرى" };
}
