import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/types";
import { todayRiyadh } from "@/lib/date";

export interface Day {
  id: string;
  date: string;
}

/** أيام الدراسة (بلا الإجازات) مرتبة من الأقدم */
export async function getStudyDays(db: SupabaseClient<Database>, seasonId: string): Promise<Day[]> {
  const { data } = await db.from("program_days").select("id, day_date").eq("season_id", seasonId).eq("is_holiday", false).order("day_date");
  return (data ?? []).map((d) => ({ id: d.id, date: d.day_date }));
}

/** يوم الحلقة إن كان اليوم دراسة، وآخر يوم مضى، واليوم القادم */
export async function getOpenDays(db: SupabaseClient<Database>, seasonId: string) {
  const all = await getStudyDays(db, seasonId);
  const iso = todayRiyadh();
  return {
    today: all.find((d) => d.date === iso) ?? null,
    last: [...all].reverse().find((d) => d.date <= iso) ?? null,
    next: all.find((d) => d.date > iso) ?? null,
    past: all.filter((d) => d.date <= iso),
    all,
  };
}
