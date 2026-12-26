import "server-only";
import { cookies } from "next/headers";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { PARENT_COOKIE_NAME, verifyParentToken } from "@/lib/parent-session";
import { MAJD } from "@/lib/trial-id";

/** محادثة واتساب التجربة يراها طرفاها فقط: فريق الإدارة، وولي أمر مجد */
export async function seesChat(): Promise<boolean> {
  const parent = verifyParentToken((await cookies()).get(PARENT_COOKIE_NAME)?.value);
  if (parent) {
    const { data } = await createAdminClient().from("students").select("guardian_phone").eq("id", MAJD).maybeSingle();
    if (data?.guardian_phone === parent.phone) return true;
  }
  const { data: staff } = await (await createClient()).rpc("is_staff");
  return !!staff;
}
