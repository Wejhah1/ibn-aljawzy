import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getLeaders } from "@/lib/leaders";
import { getPublicCircles } from "@/lib/public-circles";
import { getOpenRegistration } from "@/lib/registration";
import { getProgramInfo } from "@/lib/settings";
import { circleStyle, fullCircle, isMorning, circleTitle } from "@/lib/id/circles";
import { fmt, nPoints, nStudents } from "@/lib/id/words";
import { circleVars, Go, Head, Icon, Row, Section, Shamsa, Sq } from "@/components/id/ui";
import { TrialStrip } from "@/components/layout/trial-strip";

const find = async (slug: string) => (await getPublicCircles()).find((c) => c.slug === slug);

export async function generateMetadata({ params }: PageProps<"/halaqat/[slug]">): Promise<Metadata> {
  const c = await find((await params).slug);
  return c ? { title: circleTitle(fullCircle(c.name)) } : {};
}

export default async function CirclePage({ params }: PageProps<"/halaqat/[slug]">) {
  const circle = await find((await params).slug);
  if (!circle) notFound();
  const admin = createAdminClient();
  const [{ all, circles }, info, registration] = await Promise.all([getLeaders(await createClient()), getProgramInfo(admin), getOpenRegistration(admin)]);
  const s = circleStyle(circle.name);
  // كما في الصدارة العامة: الاسم الأول والعائلة، ولا يُرسل معرّف الطالب
  const top = all.filter((r) => r.circle === circle.name && r.points > 0).slice(0, 3);
  const rank = circles.findIndex((c) => c.name === circle.name);
  const avg = circles[rank]?.avg ?? 0;
  const open = registration?.choose && registration.circles.some((c) => c.id === circle.id) ? registration : null;

  return (
    <main className="id-page min-h-dvh" style={circleVars(s)}>
      <TrialStrip />
      <Head title={circleTitle(s.short)} sub={fullCircle(circle.name)} i={s.i} back="/">
        <Shamsa i={s.i} w={132} tone="w" className="mx-auto mt-5 block" style={{ marginInline: "auto" }} />
      </Head>
      <div className="pad space-y-7" style={{ maxWidth: 760 }}>
        <div className="list">
          <Row start={<Sq icon="طالب" />} title={nStudents(circle.n)} sub="في هذا الموسم" />
          <Row start={<Sq icon="متأخر" />} title={isMorning(circle.name) ? "صباحًا" : "بعد صلاة العصر"} sub="من الأحد إلى الخميس" />
          <Row start={<Sq icon="بيت" />} title={info.mosque_name} sub={info.address || undefined} />
          {avg > 0 && <Row href="/leaderboard" start={<Sq icon="تكريم" />} title={rank === 0 ? "في صدارة الحلقات" : `المركز ${rank + 1} بين الحلقات`} sub={`${nPoints(avg)} لكل طالب`} end={<Go />} />}
        </div>
        {top.length > 0 && (
          <Section title="أوائل الحلقة">
            <div className="list">
              {top.map((r, k) => (
                <Row key={k} start={<span className="sb2">{k + 1}</span>} title={r.name} end={<b className="text-[18px]">{fmt(r.points)}</b>} />
              ))}
            </div>
          </Section>
        )}
        <div className="grid gap-2.5">
          {open && (
            <Link href={`/join/${open.token}?circle=${circle.id}`} className="btn g w">
              سجّل ابنك في الحلقة
            </Link>
          )}
          <Link href="/portal/login" className="btn w">
            <Icon name="طالب" size={20} />
            متابعة ابني
          </Link>
        </div>
      </div>
    </main>
  );
}
