import "server-only";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { supervisorsOnly } from "@/lib/teacher";
import { isTrial } from "@/lib/trial";

export type Result = { error?: string };
export const TRY = "لم يُحفظ، جرّب مرة أخرى";
export const shortPassword = (p: unknown) => (String(p ?? "").length < 8 ? "كلمة المرور 8 أحرف على الأقل" : null);

/** سبب منع إدارة الحسابات، أو null للمدير في الموقع الرسمي */
export async function accountsBlocked(): Promise<string | null> {
  const { data } = await (await createClient()).rpc("is_admin");
  if (data !== true) return "هذا متاح للمدير فقط";
  return isTrial() ? "الحسابات تُدار من الموقع الرسمي، لا من نسخة التجربة" : null;
}

/** إعدادات المجمع ومحتواه للمدير والمشرف، لا للمعلم */
export async function staffDb() {
  const db = await createClient();
  const no = await supervisorsOnly(db);
  return { db, error: no ? "هذا متاح لإدارة المجمع فقط" : null };
}

/** ينشئ حساب دخول، ثم يكمله finish. إن لم يكتمل يُحذف، فلا يبقى حساب ناقص الصلاحية. */
export async function createAccount(o: { name: string; username: string; password: string }, finish: (db: ReturnType<typeof createAdminClient>, id: string, name: string) => Promise<boolean>): Promise<Result> {
  const name = String(o.name ?? "").replace(/\s+/g, " ").trim().slice(0, 80);
  const username = String(o.username ?? "").trim().toLowerCase();
  if (!name) return { error: "اكتب الاسم" };
  if (!/^[a-z0-9][a-z0-9._-]{2,29}$/.test(username)) return { error: "اسم المستخدم حروف إنجليزية أو أرقام بلا مسافات، من 3 فأكثر" };
  const short = shortPassword(o.password);
  if (short) return { error: short };
  const db = createAdminClient();
  const { data, error } = await db.auth.admin.createUser({ email: `${username}@ibn-aljawzy.local`, password: o.password, email_confirm: true, user_metadata: { full_name: name } });
  if (error || !data.user) return { error: error?.message.toLowerCase().includes("already") ? "اسم المستخدم مأخوذ، جرّب غيره" : "تعذّر إنشاء الحساب، جرّب مرة أخرى" };
  if (await finish(db, data.user.id, name).catch(() => false)) return {};
  await db.auth.admin.deleteUser(data.user.id);
  return { error: "تعذّر إنشاء الحساب، جرّب مرة أخرى" };
}

/** اسم الدخول لكل حساب */
export async function usernames(): Promise<Map<string, string>> {
  const { data } = await createAdminClient().auth.admin.listUsers({ perPage: 1000 });
  return new Map(((data?.users ?? []) as { id: string; email?: string }[]).map((u) => [u.id, (u.email ?? "").replace(/@ibn-aljawzy\.local$/, "")]));
}
