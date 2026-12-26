"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getDoc, putDoc } from "@/lib/docs";
import { isTrial } from "@/lib/trial";

type Result = { error?: string };
const NO = "هذا متاح للمدير فقط";
const TRIAL = "الحسابات تُدار من الموقع الرسمي، لا من نسخة التجربة";
const SHORT = "كلمة المرور 8 أحرف على الأقل";

async function isAdmin() {
  const db = await createClient();
  const { data } = await db.rpc("is_admin");
  return data === true;
}
/** حساب معلم مفتوح له حلقة، فلا تُغيَّر من هنا كلمة مرور مدير */
const isTeacher = async (id: string) => !!(await getDoc(createAdminClient(), "teacher", id));

export async function createTeacherAction(o: { circleId: string; name: string; username: string; password: string }): Promise<Result> {
  if (!(await isAdmin())) return { error: NO };
  if (isTrial()) return { error: TRIAL };
  const name = String(o.name ?? "").replace(/\s+/g, " ").trim().slice(0, 80);
  const username = String(o.username ?? "").trim().toLowerCase();
  const password = String(o.password ?? "");
  if (!name) return { error: "اكتب اسم المعلم" };
  if (!/^[a-z0-9][a-z0-9._-]{2,29}$/.test(username)) return { error: "اسم المستخدم حروف إنجليزية أو أرقام بلا مسافات، من 3 فأكثر" };
  if (password.length < 8) return { error: SHORT };
  const db = createAdminClient();
  const { data: circle } = await db.from("circles").select("id, teacher_name").eq("id", o.circleId).maybeSingle();
  if (!circle) return { error: "الحلقة غير موجودة" };
  const { data, error } = await db.auth.admin.createUser({ email: `${username}@ibn-aljawzy.local`, password, email_confirm: true, user_metadata: { full_name: name } });
  if (error || !data.user) return { error: error?.message.toLowerCase().includes("already") ? "اسم المستخدم مأخوذ، جرّب غيره" : "تعذّر إنشاء الحساب، جرّب مرة أخرى" };
  try {
    await putDoc(db, "teacher", data.user.id, { circleId: circle.id });
  } catch {
    // حساب بلا حلقة يفتح لوحة الإدارة، فلا نتركه
    await db.auth.admin.deleteUser(data.user.id);
    return { error: "تعذّر ربط الحساب بالحلقة، جرّب مرة أخرى" };
  }
  if (!circle.teacher_name) await db.from("circles").update({ teacher_name: name }).eq("id", circle.id);
  revalidatePath("/admin/teachers");
  return {};
}

export async function setTeacherPasswordAction(id: string, password: string): Promise<Result> {
  if (!(await isAdmin())) return { error: NO };
  if (isTrial()) return { error: TRIAL };
  if (String(password ?? "").length < 8) return { error: SHORT };
  if (!(await isTeacher(id))) return { error: "هذا ليس حساب معلم" };
  const { error } = await createAdminClient().auth.admin.updateUserById(id, { password });
  return error ? { error: "لم تتغيّر، جرّب مرة أخرى" } : {};
}

export async function setTeacherActiveAction(id: string, on: boolean): Promise<Result> {
  if (!(await isAdmin())) return { error: NO };
  if (isTrial()) return { error: TRIAL };
  if (!(await isTeacher(id))) return { error: "هذا ليس حساب معلم" };
  const { error } = await createAdminClient().from("profiles").update({ is_active: on }).eq("id", id);
  revalidatePath("/admin/teachers");
  return error ? { error: "لم يُحفظ، جرّب مرة أخرى" } : {};
}

export async function moveTeacherAction(id: string, circleId: string): Promise<Result> {
  if (!(await isAdmin())) return { error: NO };
  if (isTrial()) return { error: TRIAL };
  const db = createAdminClient();
  if (!(await isTeacher(id))) return { error: "هذا ليس حساب معلم" };
  const { data } = await db.from("circles").select("id").eq("id", circleId).maybeSingle();
  if (!data) return { error: "الحلقة غير موجودة" };
  try {
    await putDoc(db, "teacher", id, { circleId });
  } catch {
    return { error: "لم يُحفظ، جرّب مرة أخرى" };
  }
  revalidatePath("/admin/teachers");
  return {};
}
