import { headers } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { listDocs } from "@/lib/docs";
import { getOpenRegistration, type Application } from "@/lib/registration";
import { hijriWeekday } from "@/lib/date";
import { isTrial } from "@/lib/trial";
import { getCircles } from "@/lib/roster";
import { sortCircles } from "@/lib/id/circles";
import { RegistrationClient } from "./registration-client";

export default async function RegistrationPage() {
  const db = await createClient();
  const [circles, reg, apps, h] = await Promise.all([
    getCircles(db).then((L) => L.map(({ id, name }) => ({ id, name }))),
    getOpenRegistration(db),
    listDocs<Application>(db, "application"),
    headers(),
  ]);
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "";
  return (
    <RegistrationClient
      circles={sortCircles(circles)}
      open={reg ? { url: `${host.startsWith("localhost") ? "http" : "https"}://${host}/join/${reg.token}`, token: reg.token, choose: !!reg.choose, circles: reg.circles, until: hijriWeekday(reg.until) } : null}
      apps={apps.map((a) => ({ key: a.key, ...a.value })).sort((a, b) => b.at.localeCompare(a.at))}
      trial={isTrial()}
    />
  );
}
