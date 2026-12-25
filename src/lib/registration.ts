import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/types";
import { getDoc, listDocs } from "@/lib/docs";
import { todayRiyadh } from "@/lib/date";

export interface Registration {
  token: string;
    circles: { id: string; name: string }[];
  /** المقاعد في كل حلقة مفتوحة */
  seats: number;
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
  circle?: string;
  studentId?: string;
  /** كتب الرمز الذي وصل إلى جواله. غير موجود في الطلبات التي سبقت الرمز. */
  verified?: boolean;
}

type Db = SupabaseClient<Database>;

export async function countSeats(db: Db, r: Registration) {
  const apps = await listDocs<Application>(db, "application", { prefix: `${r.token}:` });
  return Math.max(0, r.seats * r.circles.length - apps.filter((a) => a.value.status !== "declined").length);
}

/** التسجيل المفتوح الآن فقط: لم يُغلق، ولم ينته وقته، وفيه مقاعد */
export async function getOpenRegistration(db: Db): Promise<(Registration & { left: number }) | null> {
  const r = await getDoc<Registration>(db, "registration", "current").catch(() => null);
  if (!r?.open || r.until < todayRiyadh()) return null;
  const left = await countSeats(db, r);
  return left > 0 ? { ...r, left } : null;
}
