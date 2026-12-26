import "server-only";
import { cache } from "react";
import { createAdminClient } from "@/lib/supabase/admin";
import { circleStyle, sortCircles } from "@/lib/id/circles";

/** روابط الحلقات ثابتة بين المواسم، فلا ينكسر رابط نُشر في مجموعة الأهالي */
const SLUGS = ["shanqiti", "jibrin", "baz", "ghudayyan", "albani", "humaid", "quud", "morning"];

/** حلقات الموسم الحالي التي فيها طلاب، بالعدد فقط دون أي اسم */
export const getPublicCircles = cache(async () => {
  const db = createAdminClient();
  const { data: season } = await db.from("seasons").select("id").eq("status", "current").maybeSingle();
  if (!season) return [];
  const { data } = await db.from("student_season_enrollments").select("circles(id, name)").eq("season_id", season.id).eq("status", "active");
  const by = new Map<string, { id: string; name: string; n: number }>();
  for (const e of data ?? []) {
    const c = Array.isArray(e.circles) ? e.circles[0] : e.circles;
    if (c) by.set(c.id, { ...c, n: (by.get(c.id)?.n ?? 0) + 1 });
  }
  return sortCircles([...by.values()]).map((c) => ({ ...c, slug: SLUGS[circleStyle(c.name).i] ?? c.id }));
});
