import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/types";
import { isMorning } from "@/lib/id/circles";
import { publicName } from "@/lib/id/words";

interface PublicLeaderboard {
  season_name: string | null;
  students: { id: string; full_name: string; circle_name: string | null; points: number }[];
}

/**
 * ترتيب الطلاب والحلقات. الحلقات بمتوسط الطالب حتى تتساوى الصغيرة والكبيرة.
 * الاسم المختصر هو ما يُرسل للمتصفح في الصفحات العامة، لا الاسم الكامل.
 */
export async function getLeaders(db: SupabaseClient<Database>, { full = false } = {}) {
  const { data } = await db.rpc("public_leaderboard");
  const d = (data ?? { season_name: null, students: [] }) as unknown as PublicLeaderboard;
  const all = d.students
    .filter((s) => !isMorning(s.circle_name))
    .map((s) => ({ id: s.id, name: full ? s.full_name : publicName(s.full_name), circle: s.circle_name, points: s.points }))
    .sort((a, b) => b.points - a.points || a.name.localeCompare(b.name, "ar"));
  const by = new Map<string, number[]>();
  for (const s of all) if (s.circle) by.set(s.circle, [...(by.get(s.circle) ?? []), s.points]);
  const circles = [...by].map(([name, p]) => ({ name, avg: Math.round(p.reduce((a, b) => a + b, 0) / p.length) })).sort((a, b) => b.avg - a.avg);
  return { season: d.season_name, all, circles };
}
