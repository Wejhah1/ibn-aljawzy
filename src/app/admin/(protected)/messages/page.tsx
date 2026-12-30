import { createClient } from "@/lib/supabase/server";
import { getSeason } from "@/lib/roster";
import { isTrial } from "@/lib/trial";
import { MessagesClient, type Chat } from "./messages-client";

const one = <T,>(v: T | T[] | null | undefined): T | null => (Array.isArray(v) ? (v[0] ?? null) : (v ?? null));

export default async function MessagesPage() {
  const db = await createClient();
  const [season, { data: students }, { data: notes, error }] = await Promise.all([
    getSeason(db),
    db.from("students").select("id, code, full_name, status, student_season_enrollments(season_id, circle_id, circles(name))").order("full_name"),
    // آخر ألف رسالة، وهي أقصى ما تعيده القاعدة في مرة
    db.from("parent_notes").select("id, student_id, sender, message, is_read_by_admin, created_at").order("created_at", { ascending: false }).limit(1000),
  ]);
  const people = (students ?? []).map((s) => {
    const e = s.student_season_enrollments.find((x) => x.season_id === season?.id);
    return { id: s.id, code: s.code, name: s.full_name, active: s.status === "active", circleId: e?.circle_id ?? null, circle: one(e?.circles)?.name ?? null };
  });
  const byId = new Map(people.map((p) => [p.id, p]));
  // الأحدث أولًا، فأول رسالة لكل طالب هي آخر ما في محادثته
  const chats = new Map<string, Chat>();
  for (const n of notes ?? []) {
    const p = byId.get(n.student_id);
    if (!p) continue;
    const c = chats.get(p.id) ?? { id: p.id, code: p.code, name: p.name, circle: p.circle, message: n.message, ours: n.sender === "admin", at: n.created_at, unread: 0 };
    if (n.sender === "parent" && !n.is_read_by_admin) c.unread++;
    chats.set(p.id, c);
  }
  return <MessagesClient chats={[...chats.values()]} students={people.filter((p) => p.active && p.circleId)} failed={!!error} live={isTrial()} />;
}
