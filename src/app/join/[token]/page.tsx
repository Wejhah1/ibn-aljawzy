import type { Metadata } from "next";
import Link from "next/link";
import { createAdminClient } from "@/lib/supabase/admin";
import { getOpenRegistration } from "@/lib/registration";
import { Arch, Icon, Pattern } from "@/components/id/ui";
import { TrialStrip } from "@/components/layout/trial-strip";
import { JoinForm } from "./join-form";

export const metadata: Metadata = { title: "التسجيل في حلقات الطرباق", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function JoinPage({ params }: PageProps<"/join/[token]">) {
  const { token } = await params;
  const r = await getOpenRegistration(createAdminClient());
  return (
    <div className="id-page flex min-h-dvh flex-col">
      <TrialStrip />
      {r?.token === token ? (
        <JoinForm token={token} />
      ) : (
        <div className="full" style={{ background: "var(--deep)" }}>
          <Pattern />
          <div className="mh">
            <Arch w={200} h={224} color="#C3DAC6" />
            <Icon name="قفل" size={80} />
          </div>
          <h1>التسجيل مغلق الآن</h1>
          <p>تابع صفحة المجمع، ونعلن فيها عن التسجيل القادم بإذن الله.</p>
          <Link href="/" className="btn g mt-6 w-full max-w-[380px]">
            صفحة المجمع
          </Link>
        </div>
      )}
    </div>
  );
}
