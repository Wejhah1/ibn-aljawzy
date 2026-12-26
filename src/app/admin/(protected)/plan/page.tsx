import { createClient } from "@/lib/supabase/server";
import { getRoster, getSeason } from "@/lib/roster";
import { getProgramInfo } from "@/lib/settings";
import { todayRiyadh } from "@/lib/date";
import { sortCircles } from "@/lib/id/circles";
import { makeupBoth } from "@/lib/id/english";
import { firstName } from "@/lib/id/words";
import { buildWaMeLink } from "@/lib/whatsapp";
import { owedText } from "@/lib/plan";
import { getPlans, makeupMessage } from "@/lib/plan-data";
import { PlanClient, type PlanRow } from "./plan-client";

export default async function PlanPage({ searchParams }: PageProps<"/admin/plan">) {
  const { tab, circle } = await searchParams;
  const db = await createClient();
  const season = await getSeason(db);
  if (!season)
    return (
      <main className="pad">
        <p className="wcard text-center">لا يوجد موسم حالي.</p>
      </main>
    );
  const [roster, plans, info] = await Promise.all([getRoster(db, season.id), getPlans(db, season, todayRiyadh()), getProgramInfo(db)]);
  const rows = roster.map<PlanRow>((s) => {
    const owe = plans.owe(s.id);
    const text = owedText(owe.h, owe.m);
    return { id: s.id, name: s.name, circleId: s.circleId, circle: s.circle, plan: plans.plan(s.id), owe, wa: text && s.phone ? buildWaMeLink(s.phone, makeupBoth(s.circle, firstName(s.name), owe.h, owe.m, makeupMessage(firstName(s.name), text, info.program_name))) : null };
  });
  const circles = sortCircles([...new Map(rows.flatMap((r) => (r.circleId && r.circle ? [[r.circleId, { id: r.circleId, name: r.circle }] as const] : []))).values()]);
  return <PlanClient rows={rows} circles={circles} owing={tab === "owe"} first={circles.find((c) => c.id === circle)?.id} />;
}
