import { createClient } from "@/lib/supabase/server";
import { listDocs } from "@/lib/docs";
import { getRoster, type SeasonMark } from "@/lib/roster";
import { getStudyDays } from "@/lib/days";
import { todayRiyadh } from "@/lib/date";
import { SeasonsPageClient } from "./seasons-page-client";
import { seasonState } from "./state";

export default async function SeasonsPage({ searchParams }: PageProps<"/admin/seasons">) {
  const { new: fresh } = await searchParams;
  const db = await createClient();
  const [{ data }, marks] = await Promise.all([
    db.from("seasons").select("id, name, start_date, end_date, status, weekly_off_days").order("start_date", { ascending: false }),
    listDocs<SeasonMark>(db, "season"),
  ]);
  const iso = todayRiyadh();
  const seasons = (data ?? []).map((s) => ({ ...s, state: seasonState(s, marks.find((m) => m.key === s.id)?.value, iso) }));
  const now = seasons.find((s) => s.status === "current");
  const [roster, days] = now ? await Promise.all([getRoster(db, now.id), getStudyDays(db, now.id)]) : [[], []];
  return (
    <SeasonsPageClient
      seasons={seasons}
      now={now ? { students: roster.length, circles: new Set(roster.flatMap((s) => s.circleId ?? [])).size, days: days.length, done: days.filter((d) => d.date <= iso).length } : null}
      startNew={fresh === "1"}
    />
  );
}
