import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/types";
import { getDoc } from "@/lib/docs";

/** حلقة المعلم المرتبطة بحسابه، أو null إن لم يكن الحساب لمعلم */
export async function getTeacherCircle(db: SupabaseClient<Database>, userId: string): Promise<string | null> {
  const doc = await getDoc<{ circleId: string }>(db, "teacher", userId).catch(() => null);
  return doc?.circleId ?? null;
}
