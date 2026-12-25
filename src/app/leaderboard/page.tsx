import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { getLeaders } from "@/lib/leaders";
import { LeaderView } from "@/components/id/leader-view";
import { Icon } from "@/components/id/ui";
import { TrialStrip } from "@/components/layout/trial-strip";

export default async function PublicLeaderboardPage() {
  const { all, circles } = await getLeaders(await createClient());
  return (
    <main className="id-page flex min-h-dvh flex-col">
      <TrialStrip />
      {/* المعرّف الحقيقي لا يُرسل للعامة */}
      <LeaderView back="/" rows={all.slice(0, 10).map((r, k) => ({ ...r, id: String(k) }))} circles={circles}>
        <Link href="/leaderboard/tv" className="btn w mx-auto mt-[18px] flex max-w-[760px]">
          <Icon name="تكبير" size={20} />
          اعرضها على شاشة المسجد
        </Link>
        <p className="mt-2.5 text-center text-[14px]" style={{ color: "var(--soft)" }}>
          نعرض الاسم الأول فقط، وأعلى عشرة فقط.
        </p>
      </LeaderView>
    </main>
  );
}
