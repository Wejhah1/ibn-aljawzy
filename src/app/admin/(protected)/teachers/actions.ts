"use server";

import { revalidatePath } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { getDoc, putDoc } from "@/lib/docs";
import { accountsBlocked, createAccount, shortPassword, TRY, type Result } from "@/lib/accounts";

/** حساب معلم مفتوح له حلقة، فلا تُغيَّر من هنا كلمة مرور مدير */
async function blocked(id: string) {
  const no = await accountsBlocked();
  if (no) return no;
  return (await getDoc(createAdminClient(), "teacher", id)) ? null : "هذا ليس حساب معلم";
}

export async function createTeacherAction(o: { circleId: string; name: string; username: string; password: string }): Promise<Result> {
  const no = await accountsBlocked();
  if (no) return { error: no };
  const { data: circle } = await createAdminClient().from("circles").select("id, teacher_name").eq("id", o.circleId).maybeSingle();
  if (!circle) return { error: "الحلقة غير موجودة" };
  const r = await createAccount(o, async (db, id, name) => {
    await putDoc(db, "teacher", id, { circleId: circle.id });
    if (!circle.teacher_name) await db.from("circles").update({ teacher_name: name }).eq("id", circle.id);
    return true;
  });
  revalidatePath("/admin/teachers");
  return r;
}

export async function setTeacherPasswordAction(id: string, password: string): Promise<Result> {
  const no = shortPassword(password) ?? (await blocked(id));
  if (no) return { error: no };
  const { error } = await createAdminClient().auth.admin.updateUserById(id, { password });
  return error ? { error: "لم تتغيّر، جرّب مرة أخرى" } : {};
}

export async function setTeacherActiveAction(id: string, on: boolean): Promise<Result> {
  const no = await blocked(id);
  if (no) return { error: no };
  const { error } = await createAdminClient().from("profiles").update({ is_active: on }).eq("id", id);
  revalidatePath("/admin/teachers");
  return error ? { error: TRY } : {};
}

export async function moveTeacherAction(id: string, circleId: string): Promise<Result> {
  const no = await blocked(id);
  if (no) return { error: no };
  const db = createAdminClient();
  const { data } = await db.from("circles").select("id").eq("id", circleId).maybeSingle();
  if (!data) return { error: "الحلقة غير موجودة" };
  try {
    await putDoc(db, "teacher", id, { circleId });
  } catch {
    return { error: TRY };
  }
  revalidatePath("/admin/teachers");
  return {};
}
