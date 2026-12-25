import { createClient } from "@/lib/supabase/server";
import { NewStudentForm } from "./new-student-form";

export default async function NewStudentPage() {
  const db = await createClient();
  const [{ data: season }, { data: circles }, { data: groups }] = await Promise.all([
    db.from("seasons").select("id, name").eq("status", "current").maybeSingle(),
    db.from("circles").select("id, name").eq("is_active", true).order("name"),
    db.from("groups").select("id, name").order("name"),
  ]);
  return (
    <main className="pad" style={{ maxWidth: 680 }}>
      <NewStudentForm currentSeason={season} circles={circles ?? []} groups={groups ?? []} />
    </main>
  );
}
