import { createClient } from "@/lib/supabase/server";
import { getPointsLog, getRoster, getSeason } from "@/lib/roster";
import { getDoc } from "@/lib/docs";
import { DEFAULT_RULES, type PointRules } from "@/lib/points";
import { getAutoPointsSettingsAction } from "../attendance/actions";
import { PointsClient } from "./points-client";
import { SeasonOver } from "@/components/id/season-over";

export default async function PointsPage() {
  const db = await createClient();
  const season = await getSeason(db);
  if (!season || season.ended) return <SeasonOver title="النقاط" season={season} what="منح النقاط متوقف، والصدارة باقية كما هي" />;
  const [roster, log, rules, attendance] = await Promise.all([getRoster(db, season.id), getPointsLog(db, season.id), getDoc<PointRules>(db, "rules", "points"), getAutoPointsSettingsAction(season.id)]);
  return (
    <PointsClient
      seasonId={season.id}
      students={roster.map(({ id, code, name, circleId, circle, points }) => ({ id, code, name, circleId, circle, points }))}
      log={log.log}
      today={log.today}
      rules={{ ...DEFAULT_RULES, ...rules }}
      attendance={attendance}
    />
  );
}
