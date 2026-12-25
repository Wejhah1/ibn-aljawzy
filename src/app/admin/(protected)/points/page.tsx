import { createClient } from "@/lib/supabase/server";
import { getPointsLog, getRoster, getSeason } from "@/lib/roster";
import { getDoc } from "@/lib/docs";
import { DEFAULT_RULES, type PointRules } from "@/lib/points";
import { getAutoPointsSettingsAction } from "../attendance/actions";
import { PointsClient } from "./points-client";
import { Head } from "@/components/id/ui";
import { HeadTools } from "@/components/layout/head-tools";

export default async function PointsPage({ searchParams }: PageProps<"/admin/points">) {
  const { circle, tab } = await searchParams;
  const db = await createClient();
  const season = await getSeason(db);
  if (!season)
    return (
      <>
        <Head title="النقاط" actions={<HeadTools />} />
        <main className="pad">
          <p className="wcard text-center">لا يوجد فصل حالي. ابدأ فصلًا من صفحة الفصول والإجازات.</p>
        </main>
      </>
    );
  const [roster, log, rules, attendance] = await Promise.all([getRoster(db, season.id), getPointsLog(db, season.id), getDoc<PointRules>(db, "rules", "points"), getAutoPointsSettingsAction(season.id)]);
  return (
    <PointsClient
      seasonId={season.id}
      students={roster.map(({ id, code, name, circleId, circle, points }) => ({ id, code, name, circleId, circle, points }))}
      log={log.log}
      today={log.today}
      rules={{ ...DEFAULT_RULES, ...rules }}
      attendance={attendance}
      initialCircle={typeof circle === "string" ? circle : ""}
      initialTab={tab === "log" ? 1 : tab === "rules" ? 2 : 0}
    />
  );
}
