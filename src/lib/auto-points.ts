import "server-only";
import { createHash } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/types";
import { todayRiyadh } from "@/lib/date";
import { TASMEE_KINDS, type TasmeeKind, type TasmeePoint } from "@/lib/points";

type Db = SupabaseClient<Database>;

/** يوم مضى تُكتب نقاطه بتاريخه، لتدخل في تقرير أسبوعه لا أسبوع الإدخال */
const dated = (date: string) => (date < todayRiyadh() ? { created_at: `${date}T12:00:00+03:00` } : {});

/** معرّف ثابت للحركة من الطالب واليوم والنوع، فلا يمكن أن تُكتب مرتين ولو انقطع الاتصال أو قيّمه اثنان معًا */
export function tasmeeTx(season: string, date: string, student: string, kind: TasmeeKind) {
  const h = createHash("sha256").update(`tasmee:${season}:${date}:${student}:${kind}`).digest("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

/** يجعل نقاط تسميع اليوم مطابقة لما في pts تمامًا: يزيل ما لم يعد مستحقًا ويكتب الباقي */
export async function putTasmeePoints(db: Db, o: { season: string; date: string; student: string; by: string }, pts: TasmeePoint[]) {
  const id = (k: TasmeeKind) => tasmeeTx(o.season, o.date, o.student, k);
  const gone = TASMEE_KINDS.filter((k) => !pts.some((p) => p.kind === k)).map(id);
  const del = await db.from("point_transactions").delete().in("id", gone);
  if (del.error) throw new Error(del.error.message);
  if (!pts.length) return;
  const { error } = await db.from("point_transactions").upsert(
    pts.map((p) => ({ id: id(p.kind), student_id: o.student, season_id: o.season, points: p.points, reason: p.reason, source: "adjustment" as const, created_by: o.by, ...dated(o.date) })),
    { onConflict: "id" }
  );
  if (error) throw new Error(error.message);
}

/** يوم صار إجازة لا يُحاسب عليه أحد: تُزال نقاط حضوره وخصومه، وتعود إن عاد يوم دراسة */
export async function syncDayAttendancePoints(db: Db, day: { id: string; season_id: string; day_date: string }, holiday: boolean) {
  const { data: records, error } = await db.from("attendance_records").select("id, student_id, status").eq("program_day_id", day.id);
  if (error) throw new Error(error.message);
  for (let i = 0; i < records.length; i += 50) {
    const ids = records.slice(i, i + 50).map((r) => r.id);
    const del = await db.from("point_transactions").delete().eq("source", "auto_attendance").in("attendance_record_id", ids);
    if (del.error) throw new Error(del.error.message);
  }
  if (holiday || !records.length) return;
  const { data: s, error: e } = await db.from("attendance_auto_points_settings").select("is_enabled, points_present, points_late, points_excused, points_absent").eq("season_id", day.season_id).maybeSingle();
  if (e) throw new Error(e.message);
  if (!s?.is_enabled) return;
  const of = { present: s.points_present, late: s.points_late, excused: s.points_excused, absent: s.points_absent };
  const rows = records.flatMap((r) =>
    of[r.status] ? [{ student_id: r.student_id, season_id: day.season_id, points: of[r.status], source: "auto_attendance" as const, reason: "نقاط تلقائية للحضور", attendance_record_id: r.id, ...dated(day.day_date) }] : []
  );
  if (!rows.length) return;
  const put = await db.from("point_transactions").upsert(rows, { onConflict: "attendance_record_id,source" });
  if (put.error) throw new Error(put.error.message);
}
