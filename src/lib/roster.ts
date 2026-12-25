import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/types";
import { todayRiyadh } from "@/lib/date";

type Db = SupabaseClient<Database>;
const one = <T>(v: T | T[] | null): T | null => (Array.isArray(v) ? (v[0] ?? null) : v);

export interface RosterStudent {
  id: string;
  code: string;
  name: string;
  phone: string;
  photo: string | null;
  circleId: string | null;
  circle: string | null;
  points: number;
}

export async function getSeason(db: Db) {
  const { data } = await db.from("seasons").select("id, name, start_date, end_date").eq("status", "current").maybeSingle();
  return data;
}

/** طلاب الفصل الحالي المنتظمون، بترتيب الاسم */
export async function getRoster(db: Db, seasonId: string, circleId?: string): Promise<RosterStudent[]> {
  let q = db
    .from("student_season_enrollments")
    .select("student_id, circle_id, total_points, circles(name), students(id, code, full_name, guardian_phone, photo_url, status)")
    .eq("season_id", seasonId)
    .eq("status", "active");
  if (circleId) q = q.eq("circle_id", circleId);
  const { data } = await q;
  return (data ?? [])
    .flatMap((e) => {
      const s = one(e.students);
      if (!s || s.status !== "active") return [];
      return [{ id: s.id, code: s.code, name: s.full_name, phone: s.guardian_phone, photo: s.photo_url, circleId: e.circle_id, circle: one(e.circles)?.name ?? null, points: e.total_points }];
    })
    .sort((a, b) => a.name.localeCompare(b.name, "ar"));
}

export interface PointLog {
  id: string;
  studentId: string;
  points: number;
  reason: string;
  by: string;
  at: string;
  manual: boolean;
}

/** آخر حركات النقاط، ومجموع ما كُسب اليوم */
export async function getPointsLog(db: Db, seasonId: string, limit = 60) {
  const since = `${todayRiyadh()}T00:00:00+03:00`;
  const [{ data: rows }, { data: today }, { data: profiles }] = await Promise.all([
    db.from("point_transactions").select("id, student_id, points, reason, source, created_by, created_at").eq("season_id", seasonId).order("created_at", { ascending: false }).limit(limit),
    db.from("point_transactions").select("id, student_id, points, created_at").eq("season_id", seasonId).gte("created_at", since).gt("points", 0).limit(1000),
    db.from("profiles").select("id, full_name"),
  ]);
  const who = new Map((profiles ?? []).map((p) => [p.id, p.full_name]));
  return {
    today: (today ?? []).filter((t) => new Date(t.created_at) >= new Date(since) && t.points > 0).reduce((a, t) => a + t.points, 0),
    log: (rows ?? []).slice(0, limit).map<PointLog>((r) => ({
      id: r.id,
      studentId: r.student_id,
      points: r.points,
      reason: r.reason ?? (r.source === "auto_attendance" ? "حضور" : "بلا سبب"),
      by: r.source === "auto_attendance" ? "تلقائي" : (r.created_by && who.get(r.created_by)) || "",
      at: r.created_at,
      manual: r.source === "manual",
    })),
  };
}
