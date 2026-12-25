import { headers } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { getDoc, listDocs } from "@/lib/docs";
import { countSeats, type Application, type Registration } from "@/lib/registration";
import { hijriWeekday, todayRiyadh } from "@/lib/date";
import { isTrial } from "@/lib/trial";
import { getCircles } from "@/lib/roster";
import { sortCircles } from "@/lib/id/circles";
import { RegistrationClient } from "./registration-client";

export default async function RegistrationPage() {
  const db = await createClient();
  const [circles, reg, apps, h] = await Promise.all([
    getCircles(db).then((L) => L.map(({ id, name }) => ({ id, name }))),
    getDoc<Registration>(db, "registration", "current"),
    listDocs<Application>(db, "application"),
    headers(),
  ]);
  const left = reg ? await countSeats(db, reg) : 0;
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "";
  const live = !!reg?.open && reg.until >= todayRiyadh();
  return (
    <RegistrationClient
      circles={sortCircles(circles)}
      open={live && reg ? { url: `${host.startsWith("localhost") ? "http" : "https"}://${host}/join/${reg.token}`, circles: reg.circles, seats: reg.seats, left, until: hijriWeekday(reg.until) } : null}
      apps={apps.map((a) => ({ key: a.key, ...a.value })).sort((a, b) => b.at.localeCompare(a.at))}
      trial={isTrial()}
    />
  );
}
