import { createClient } from "@/lib/supabase/server";
import { getSeason } from "@/lib/roster";
import { StudentsListClient } from "./students-list-client";

const one = <T,>(v: T | T[] | null | undefined): T | null => (Array.isArray(v) ? (v[0] ?? null) : (v ?? null));

export default async function StudentsPage({ searchParams }: PageProps<"/admin/students">) {
  const { q, status, circle } = await searchParams;
  const db = await createClient();
  const season = await getSeason(db);
  const [{ data: students }, { data: circles }, { data: groups }, { data: notes }, { data: absences }] = await Promise.all([
    db
      .from("students")
      .select("id, code, full_name, guardian_phone, status, student_season_enrollments(season_id, circle_id, total_points, circles(name), groups(name))")
      .order("full_name"),
    db.from("circles").select("id, name").eq("is_active", true).order("name"),
    db.from("groups").select("id, name").order("name"),
    db.from("parent_notes").select("student_id").eq("sender", "parent").eq("is_read_by_admin", false),
    // الغياب وحده، لا كل سجلات الحضور
    season
      ? db.from("attendance_records").select("student_id, program_day_id, status").eq("season_id", season.id).eq("status", "absent")
      : Promise.resolve({ data: [] as { student_id: string }[] }),
  ]);
  const unread = new Set((notes ?? []).map((n) => n.student_id));
  const missed = new Map<string, number>();
  for (const a of absences ?? []) missed.set(a.student_id, (missed.get(a.student_id) ?? 0) + 1);

  return (
    <StudentsListClient
      rows={(students ?? []).map((s) => {
        const e = s.student_season_enrollments.find((x) => x.season_id === season?.id);
        return {
          id: s.id,
          code: s.code,
          name: s.full_name,
          phone: s.guardian_phone,
          active: s.status === "active",
          circleId: e?.circle_id ?? null,
          circle: one(e?.circles)?.name ?? null,
          group: one(e?.groups)?.name ?? null,
          points: e?.total_points ?? 0,
          missed: missed.get(s.id) ?? 0,
          unread: unread.has(s.id),
        };
      })}
      circles={circles ?? []}
      groups={groups ?? []}
      initial={{ q: typeof q === "string" ? q : "", circle: status === "dropped_out" ? "out" : typeof circle === "string" ? circle : "" }}
    />
  );
}
