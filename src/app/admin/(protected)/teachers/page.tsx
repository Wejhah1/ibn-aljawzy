import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { listDocs } from "@/lib/docs";
import { getCircles } from "@/lib/roster";
import { circleStyle, sortCircles } from "@/lib/id/circles";
import { isTrial } from "@/lib/trial";
import { TeachersClient } from "./teachers-client";

export default async function TeachersPage() {
  const db = await createClient();
  const { data: admin } = await db.rpc("is_admin");
  if (!admin)
    return (
      <main className="pad">
        <p className="wcard text-center">حسابات المعلمين يديرها المدير فقط.</p>
      </main>
    );
  const [circles, links, { data: profiles }, users] = await Promise.all([
    getCircles(db),
    listDocs<{ circleId: string }>(db, "teacher"),
    db.from("profiles").select("id, full_name, is_active"),
    createAdminClient().auth.admin.listUsers({ perPage: 1000 }),
  ]);
  const email = new Map(((users.data?.users ?? []) as { id: string; email?: string }[]).map((u) => [u.id, u.email ?? ""]));
  const teachers = links.flatMap((l) => {
    const p = profiles?.find((x) => x.id === l.key);
    return p ? [{ id: p.id, name: p.full_name, active: p.is_active, username: (email.get(p.id) ?? "").replace(/@ibn-aljawzy\.local$/, ""), circleId: l.value.circleId }] : [];
  });
  return <TeachersClient trial={isTrial()} teachers={teachers} circles={sortCircles(circles).map((c) => ({ id: c.id, i: circleStyle(c.name).i, short: circleStyle(c.name).short, teacher: c.teacher_name }))} />;
}
