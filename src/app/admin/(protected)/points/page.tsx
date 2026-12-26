import { createClient } from "@/lib/supabase/server";
import { getPointsLog, getRoster, getSeason } from "@/lib/roster";
import { getDoc } from "@/lib/docs";
import { cleanManual, DEFAULT_RULES, type ManualPoint, type PointRules } from "@/lib/points";
import { getAutoPointsSettingsAction } from "../attendance/actions";
import { PointsClient } from "./points-client";
import { isMorning } from "@/lib/id/circles";
import { SeasonOver } from "@/components/id/season-over";

export default async function PointsPage() {
  const db = await createClient();
  const season = await getSeason(db);
  if (!season || season.ended) return <SeasonOver title="النقاط" season={season} what="منح النقاط متوقف، والصدارة باقية كما هي" />;
  const [manual, everyone, log, rules, attendance] = await Promise.all([getDoc<{ items: ManualPoint[] }>(db, "rules", "manual"), getRoster(db, season.id), getPointsLog(db, season.id), getDoc<PointRules>(db, "rules", "points"), getAutoPointsSettingsAction(season.id)]);
  // لا نقاط في الحلقة الصباحية
  const roster = everyone.filter((s) => !isMorning(s.circle));
  const out = new Set(everyone.filter((s) => isMorning(s.circle)).map((s) => s.id));
  return (
    <PointsClient
      seasonId={season.id}
      season={season.name}
      students={roster.map(({ id, code, name, circleId, circle, points }) => ({ id, code, name, circleId, circle, points }))}
      log={log.log.filter((l) => !out.has(l.studentId))}
      today={log.today(out)}
      rules={{ ...DEFAULT_RULES, ...rules }}
      attendance={attendance}
      manual={cleanManual(manual?.items)}
    />
  );
}
