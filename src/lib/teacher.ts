import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/types";
import { getDoc } from "@/lib/docs";

/** حلقة المعلم المرتبطة بحسابه، أو null إن لم يكن الحساب لمعلم */
export async function getTeacherCircle(db: SupabaseClient<Database>, userId: string): Promise<string | null> {
  const doc = await getDoc<{ circleId: string }>(db, "teacher", userId).catch(() => null);
  return doc?.circleId ?? null;
}

/**
 * النقاط والأوسمة يمنحها المشرفون وحدهم، والمعلم يحضّر ويقيّم فتُحسب نقاطه تلقائيًا.
 * يعيد سبب المنع، أو null إن كان الحساب لمشرف. إن تعذّر التأكد نمنع.
 */
export async function supervisorsOnly(db: SupabaseClient<Database>): Promise<string | null> {
  const no = "منح النقاط للمشرفين فقط";
  const { data: auth } = await db.auth.getUser();
  if (!auth.user) return "سجّل الدخول من جديد";
  const [{ data: staff }, { data: admin }] = await Promise.all([db.rpc("is_staff"), db.rpc("is_admin")]);
  if (admin) return null;
  if (!staff) return no;
  try {
    return (await getDoc(db, "teacher", auth.user.id)) ? no : null;
  } catch {
    return no;
  }
}
