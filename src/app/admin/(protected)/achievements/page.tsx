import { createClient } from "@/lib/supabase/server";
import { getRoster, getSeason } from "@/lib/roster";
import { AchievementsPageClient } from "./achievements-page-client";

export default async function AchievementsPage() {
  const db = await createClient();
  const season = await getSeason(db);
  const [{ data: achievements }, { data: badges }, { data: flags }, roster] = await Promise.all([
    db.from("achievements").select("*").order("created_at"),
    db.from("badges").select("*").order("created_at"),
    db.from("flags").select("*").order("created_at"),
    season ? getRoster(db, season.id) : [],
  ]);
  return (
    <AchievementsPageClient
      achievements={achievements ?? []}
      badges={badges ?? []}
      flags={flags ?? []}
      students={roster.map(({ id, code, name, circleId, circle }) => ({ id, code, name, circleId, circle }))}
    />
  );
}
