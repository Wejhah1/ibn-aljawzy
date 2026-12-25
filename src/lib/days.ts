import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/types";
import { todayRiyadh } from "@/lib/date";
import { listDocs } from "@/lib/docs";
import type { Tasmee } from "@/lib/tasmee";

export interface Day {
  id: string;
  date: string;
}

/** أيام الدراسة (بلا الإجازات) مرتبة من الأقدم */
export async function getStudyDays(db: SupabaseClient<Database>, seasonId: string): Promise<Day[]> {
  const { data } = await db.from("program_days").select("id, day_date").eq("season_id", seasonId).eq("is_holiday", false).order("day_date");
  return (data ?? []).map((d) => ({ id: d.id, date: d.day_date }));
}

/** سجلات الحضور لأيام محددة، على دفعات حتى لا نتجاوز حد الألف صف في الطلب الواحد */
export async function getAttendance(db: SupabaseClient<Database>, days: Pick<Day, "id">[], ids?: string[]) {
  const parts = Array.from({ length: Math.ceil(days.length / 5) }, (_, k) => days.slice(k * 5, k * 5 + 5));
  const got = await Promise.all(
    parts.map((p) => {
      let q = db.from("attendance_records").select("student_id, program_day_id, status").in("program_day_id", p.map((d) => d.id));
      if (ids && ids.length <= 60) q = q.in("student_id", ids);
      return q;
    })
  );
  return got.flatMap((g) => g.data ?? []);
}

/** التسميع في أيام مرتبة، على دفعات متوازية لأن الموسم كله آلاف السجلات */
export async function getTasmee(db: SupabaseClient<Database>, days: Day[]) {
  const parts = Array.from({ length: Math.ceil(days.length / 5) }, (_, k) => days.slice(k * 5, k * 5 + 5));
  const got = await Promise.all(parts.map((p) => listDocs<Tasmee>(db, "tasmee", { from: p[0].date, to: p.at(-1)!.date })));
  return got.flat().map((d) => ({ student: d.key.slice(11), h: d.value.h, m: d.value.m }));
}

/** كل غياب بلا عذر في الموسم (أو لطالب واحد)، ولو تجاوز ألف سجل */
export async function listAbsences(db: SupabaseClient<Database>, seasonId: string, studentId?: string) {
  const out = new Map<string, { day: string; student: string }>();
  for (let at = 0; ; at += 1000) {
    let q = db.from("attendance_records").select("student_id, program_day_id, status").eq("season_id", seasonId).eq("status", "absent");
    if (studentId) q = q.eq("student_id", studentId);
    const { data } = await q.order("id").range(at, at + 999);
    for (const a of data ?? []) out.set(`${a.program_day_id}:${a.student_id}`, { day: a.program_day_id, student: a.student_id });
    if ((data?.length ?? 0) < 1000) return [...out.values()];
  }
}
export const getAbsences = async (db: SupabaseClient<Database>, seasonId: string) => (await listAbsences(db, seasonId)).map((a) => a.student);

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
