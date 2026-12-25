import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/types";
import { getDoc } from "@/lib/docs";
import { todayRiyadh } from "@/lib/date";

export interface Registration {
  token: string;
  /** ولي الأمر يختار الحلقة من circles. وإلا سجّل بلا حلقة، ووزّعته الإدارة عند القبول */
  choose?: boolean;
  circles: { id: string; name: string }[];
  /** آخر يوم للتسجيل YYYY-MM-DD */
  until: string;
  open: boolean;
  openedAt: string;
}
export interface Application {
  token: string;
  name: string;
  age: number;
  memorized: string;
  phone: string;
  at: string;
  status: "new" | "accepted" | "declined";
  /** الحلقة التي اختارها ولي الأمر */
  wants?: { id: string; name: string };
  circle?: string;
  studentId?: string;
  /** كتب الرمز الذي وصل إلى جواله. غير موجود في الطلبات التي سبقت الرمز. */
  verified?: boolean;
}

type Db = SupabaseClient<Database>;

/** التسجيل المفتوح الآن فقط: لم يُغلق، ولم ينته وقته */
export async function getOpenRegistration(db: Db): Promise<Registration | null> {
  const r = await getDoc<Registration>(db, "registration", "current").catch(() => null);
  return r?.open && r.until >= todayRiyadh() ? r : null;
}
