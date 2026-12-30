import "server-only";
import type { createClient } from "@/lib/supabase/server";
import { isTrial } from "@/lib/trial";
import { MAJD } from "@/lib/trial-id";
import { listWaNotes, windowEnds } from "@/lib/whatsapp-inbox";

/** رسائل ولي أمر الطالب من الأقدم إلى الأحدث. فتحها يجعلها مقروءة. */
export async function readConversation(db: Awaited<ReturnType<typeof createClient>>, id: string) {
  const [{ data }, wa] = await Promise.all([
    db.from("parent_notes").select("id, sender, message, created_at, is_read_by_admin").eq("student_id", id).order("created_at", { ascending: true }),
    isTrial() && id === MAJD ? listWaNotes() : null,
  ]);
  const waOf = new Map(wa?.map((n) => [n.id, n]));
  const unread = !!data?.some((n) => n.sender === "parent" && !n.is_read_by_admin);
  if (unread) await db.from("parent_notes").update({ is_read_by_admin: true }).eq("student_id", id).eq("sender", "parent");
  return {
    unread,
    notes: (data ?? []).map((n) => ({ ...n, wa: waOf.get(n.id)?.wa, mime: waOf.get(n.id)?.media?.mime })),
    waUntil: wa && windowEnds(wa),
  };
}
