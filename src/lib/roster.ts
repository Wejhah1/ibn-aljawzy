import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/types";
import { todayRiyadh } from "@/lib/date";
import { isMorning } from "@/lib/id/circles";
import { listDocs } from "@/lib/docs";
import { attendanceReason } from "@/lib/points";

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

export interface SeasonMark {
  /** أُنهي الموسم: يبقى معروضًا بنتائجه، ويتوقف التحضير والنقاط */
  endedAt?: string;
  by?: string;
  /** موسم جُهّز ولم يبدأ: ما يُنقل إليه من الموسم الحالي لحظة بدئه */
  carry?: { circles: boolean; points: boolean };
}

/** الموسم الحالي، أو موسم بعينه لعرضه وطباعة تقاريره */
export async function getSeason(db: Db, id?: string) {
  const q = db.from("seasons").select("id, name, start_date, end_date, status");
  const [{ data }, marks] = await Promise.all([(id ? q.eq("id", id) : q.eq("status", "current")).maybeSingle(), listDocs<SeasonMark>(db, "season").catch(() => [])]);
  if (!data) return null;
  const mark = marks.find((m) => m.key === data.id)?.value;
  const past = data.status !== "current";
  return { ...data, past, ended: past || !!mark?.endedAt };
}

/** سبب منع التحضير والنقاط، أو null إن كان الموسم مفتوحًا */
export async function seasonClosed(db: Db): Promise<string | null> {
  const s = await getSeason(db);
  return !s ? "لا يوجد موسم حالي" : s.ended ? "انتهى الموسم. للتعديل تراجع عن إنهائه من صفحة المواسم" : null;
}

/** حلقات الموسم وحده (الحالي إن لم يُحدَّد): لكل موسم نسخته من الحلقات بالأسماء نفسها */
export async function getCircles(db: Db, seasonId?: string) {
  const [{ data }, season] = await Promise.all([
    db.from("circles").select("*").order("created_at"),
    seasonId ? seasonId : db.from("seasons").select("id").eq("status", "current").maybeSingle().then((r) => r.data?.id),
  ]);
  return (data ?? []).filter((c) => !season || !c.season_id || c.season_id === season);
}

/** لقوائم الاختيار: الحلقات العاملة بترتيب الاسم */
export const pickCircles = (L: Awaited<ReturnType<typeof getCircles>>) => L.filter((c) => c.is_active).map(({ id, name }) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name, "ar"));

/**
 * طلاب الموسم المنتظمون، بترتيب الاسم.
 * في موسم مضى نعرض من كان منتظمًا فيه وقتها، ولو انقطع بعده.
 */
export async function getRoster(db: Db, seasonId: string, circleId?: string, past = false): Promise<RosterStudent[]> {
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
      if (!s || (!past && s.status !== "active")) return [];
      return [{ id: s.id, code: s.code, name: s.full_name, phone: s.guardian_phone, photo: s.photo_url, circleId: e.circle_id, circle: one(e.circles)?.name ?? null, points: isMorning(one(e.circles)?.name) ? 0 : e.total_points }];
    })
    .sort((a, b) => a.name.localeCompare(b.name, "ar"));
}

/** سبب الحركة التي يبدأ بها الطالب موسمه إن اختير إكمال النقاط */
export const CARRIED = "رصيد من الموسم السابق";

export interface PointLog {
  id: string;
  studentId: string;
  points: number;
  reason: string;
  by: string;
  at: string;
  manual: boolean;
}

/** آخر حركات النقاط، ومجموع ما كُسب اليوم. اليدوية والتلقائية تُجلبان منفصلتين، فلا تدفن التلقائية ما منحه المشرفون. */
export async function getPointsLog(db: Db, seasonId: string, limit = 60) {
  const since = `${todayRiyadh()}T00:00:00+03:00`;
  const rowsOf = (auto: boolean) => {
    const q = db.from("point_transactions").select("id, student_id, points, reason, source, created_by, created_at, attendance_records(status)").eq("season_id", seasonId);
    return (auto ? q.in("source", ["auto_attendance", "adjustment"]) : q.in("source", ["manual", "achievement"])).order("created_at", { ascending: false }).limit(limit);
  };
  const [{ data: manual }, { data: auto }, { data: today }, { data: profiles }] = await Promise.all([
    rowsOf(false),
    rowsOf(true),
    db.from("point_transactions").select("id, student_id, points, created_at").eq("season_id", seasonId).gte("created_at", since).gt("points", 0).limit(1000),
    db.from("profiles").select("id, full_name"),
  ]);
  const rows = [...(manual ?? []), ...(auto ?? [])].sort((a, b) => b.created_at.localeCompare(a.created_at));
  const who = new Map((profiles ?? []).map((p) => [p.id, p.full_name]));
  return {
    today: (skip?: Set<string>) => (today ?? []).filter((t) => new Date(t.created_at) >= new Date(since) && t.points > 0 && !skip?.has(t.student_id)).reduce((a, t) => a + t.points, 0),
    log: rows.filter((r) => r.reason !== CARRIED).map<PointLog>((r) => ({
      id: r.id,
      studentId: r.student_id,
      points: r.points,
      reason: r.source === "auto_attendance" ? attendanceReason(one(r.attendance_records)?.status) : (r.reason ?? "بلا سبب"),
      by: r.source === "auto_attendance" || r.source === "adjustment" ? "تلقائي" : (r.created_by && who.get(r.created_by)) || "",
      at: r.created_at,
      manual: r.source === "manual",
    })),
  };
}
