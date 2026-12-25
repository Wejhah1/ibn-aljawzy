import { createClient } from "@/lib/supabase/server";
import { getProgramInfo } from "@/lib/settings";
import { getRoster, getSeason } from "@/lib/roster";
import { circleRef, sortCircles } from "@/lib/id/circles";
import { hijriFull, todayRiyadh } from "@/lib/date";
import { PrintingClient } from "./printing-client";

export default async function PrintingPage({ searchParams }: PageProps<"/admin/printing">) {
  const { student, tab, circle } = await searchParams;
  const db = await createClient();
  const [season, info, { data: circles }] = await Promise.all([getSeason(db), getProgramInfo(db), db.from("circles").select("id, name, teacher_name")]);
  const roster = season ? await getRoster(db, season.id) : [];
  return (
    <PrintingClient
      students={roster.map(({ id, code, name, circleId, circle, photo }) => ({ id, code, name, circleId, circle, photo }))}
      circles={sortCircles(circles ?? []).map((c) => ({ id: c.id, teacher: c.teacher_name, ref: circleRef(c.name) }))}
      phone={info.contact_phone}
      season={season?.name ?? ""}
      date={hijriFull(todayRiyadh())}
      initialStudent={typeof student === "string" ? student : null}
      initialCircle={typeof circle === "string" ? circle : null}
      initialTab={tab === "cards" ? 1 : tab === "circles" ? 2 : 0}
    />
  );
}
