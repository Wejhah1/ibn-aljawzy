import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getSeason } from "@/lib/roster";
import { readConversation } from "@/lib/conversation";
import { circleStyle } from "@/lib/id/circles";
import { shortName } from "@/lib/id/words";
import { circleVars, Head, Icon } from "@/components/id/ui";
import { HeadTools } from "@/components/layout/head-tools";
import { Conversation } from "@/components/conversation";

const one = <T,>(v: T | T[] | null | undefined): T | null => (Array.isArray(v) ? (v[0] ?? null) : (v ?? null));

export default async function ConversationPage({ params }: PageProps<"/admin/messages/[id]">) {
  const { id } = await params;
  const db = await createClient();
  const [season, { data: student }, { data: places }, chat] = await Promise.all([
    getSeason(db),
    db.from("students").select("*").eq("id", id).maybeSingle(),
    db.from("student_season_enrollments").select("season_id, circles(name)").eq("student_id", id),
    readConversation(db, id),
  ]);
  if (!student) notFound();
  const circle = one(places?.find((e) => e.season_id === season?.id)?.circles)?.name;
  const style = circleStyle(circle);
  return (
    <div className="flex min-h-[calc(100dvh-88px-env(safe-area-inset-bottom))] flex-col md:min-h-dvh" style={circle ? circleVars(style) : undefined}>
      <Head
        title={shortName(student.full_name)}
        sub={`مع ولي أمره، ${circle ? style.short : "بلا حلقة"}`}
        i={style.i}
        back="/admin/messages"
        actions={
          <>
            <Link href={`/admin/students/${id}`} prefetch={false} className="ib" aria-label="ملف الطالب">
              <Icon name="طالب" size={23} />
            </Link>
            <HeadTools search={false} />
          </>
        }
      />
      <main className="pad flex flex-1 flex-col" style={{ maxWidth: 820 }}>
        <Conversation studentId={id} notes={chat.notes} waUntil={chat.waUntil} />
      </main>
    </div>
  );
}
