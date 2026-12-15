import { createClient } from "@/lib/supabase/server";
import { PointsClient, type PointsRow } from "./points-client";

export default async function PointsPage({ searchParams }: { searchParams: Promise<{ circle?: string; group?: string }> }) {
  const { circle = "", group = "" } = await searchParams;
  const supabase = await createClient();

  const { data: season } = await supabase.from("seasons").select("id, name").eq("status", "current").maybeSingle();
  if (!season) {
    return (
      <main className="p-(--space-8) max-w-[600px] mx-auto text-center">
        <p className="text-sm font-semibold text-ink-muted">لا يوجد موسم حالي. أنشئ موسماً أولاً من صفحة المواسم.</p>
      </main>
    );
  }

  const [{ data: circles }, { data: groups }, { data: enrollments }] = await Promise.all([
    supabase.from("circles").select("id, name").order("name"),
    supabase.from("groups").select("id, name, color_token").order("name"),
    supabase
      .from("student_season_enrollments")
      .select("student_id, circle_id, group_id, total_points, students(code, full_name, status)")
      .eq("season_id", season.id)
      .eq("status", "active"),
  ]);

  const circleName = new Map((circles ?? []).map((c) => [c.id, c.name]));
  const groupInfo = new Map((groups ?? []).map((g) => [g.id, g]));

  const rows: PointsRow[] = (enrollments ?? [])
    .flatMap((e) => {
      const s = Array.isArray(e.students) ? e.students[0] : e.students;
      if (!s || s.status !== "active") return [];
      const g = e.group_id ? groupInfo.get(e.group_id) : undefined;
      return [
        {
          studentId: e.student_id,
          code: s.code,
          fullName: s.full_name,
          circleId: e.circle_id,
          groupId: e.group_id,
          circleName: e.circle_id ? (circleName.get(e.circle_id) ?? null) : null,
          groupName: g?.name ?? null,
          groupColor: g?.color_token ?? null,
          points: e.total_points,
        },
      ];
    })
    .sort((a, b) => a.fullName.localeCompare(b.fullName, "ar"));

  return (
    <PointsClient
      seasonName={season.name}
      rows={rows}
      circles={circles ?? []}
      groups={groups ?? []}
      initialCircle={circle}
      initialGroup={group}
    />
  );
}
