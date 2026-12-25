import { createClient } from "@/lib/supabase/server";
import { getCircles, pickCircles } from "@/lib/roster";
import { NewStudentForm } from "./new-student-form";

export default async function NewStudentPage() {
  const db = await createClient();
  const [{ data: season }, circles, { data: groups }] = await Promise.all([
    db.from("seasons").select("id, name").eq("status", "current").maybeSingle(),
    getCircles(db).then(pickCircles),
    db.from("groups").select("id, name").order("name"),
  ]);
  return (
    <main className="pad" style={{ maxWidth: 680 }}>
      <NewStudentForm currentSeason={season} circles={circles} groups={groups ?? []} />
    </main>
  );
}
