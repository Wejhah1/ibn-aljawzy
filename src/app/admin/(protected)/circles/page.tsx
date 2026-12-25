import { createClient } from "@/lib/supabase/server";
import { getProgramInfo, getRemoteStudyEnabled } from "@/lib/settings";
import { getCircles } from "@/lib/roster";
import { CirclesPageClient } from "./circles-page-client";

export default async function CirclesPage() {
  const supabase = await createClient();
  const [programInfo, remoteStudyEnabled, { data: currentSeason }, circles, { data: groups }, { data: enrollmentCounts }] = await Promise.all([
    getProgramInfo(supabase),
    getRemoteStudyEnabled(supabase),
    supabase.from("seasons").select("id, name").eq("status", "current").maybeSingle(),
    getCircles(supabase),
    supabase.from("groups").select("id, name, leader_name, leader_phone, color_token").order("created_at", { ascending: true }),
    supabase.from("student_season_enrollments").select("circle_id, group_id, seasons!inner(status)").eq("status", "active").eq("seasons.status", "current"),
  ]);

  const circleCounts: Record<string, number> = {};
  const groupCounts: Record<string, number> = {};
  for (const e of enrollmentCounts ?? []) {
    if (e.circle_id) circleCounts[e.circle_id] = (circleCounts[e.circle_id] ?? 0) + 1;
    if (e.group_id) groupCounts[e.group_id] = (groupCounts[e.group_id] ?? 0) + 1;
  }

  return (
    <CirclesPageClient
      circles={circles}
      groups={groups ?? []}
      currentSeasonId={currentSeason?.id ?? null}
      circleCounts={circleCounts}
      groupCounts={groupCounts}
      programInfo={programInfo}
      remoteStudyEnabled={remoteStudyEnabled}
    />
  );
}
