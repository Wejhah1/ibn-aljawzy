import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getProgramInfo } from "@/lib/settings";
import { getOpenRegistration } from "@/lib/registration";
import { hijriDate } from "@/lib/date";
import { circleStyle, CIRCLES, sortCircles } from "@/lib/id/circles";
import { nStudents } from "@/lib/id/words";
import { Arch, Art, Go, Icon, Pattern, Row, Section, Shamsa, Sq } from "@/components/id/ui";
import { TrialStrip } from "@/components/layout/trial-strip";

interface HomepageContent {
  hero_title: string | null;
  hero_subtitle: string | null;
}
const NEWS_ICON = { "إعلان مهم": "خبر", "تكريم": "تكريم", "إنجاز": "تكريم" } as const;
const ARCHES = [110, 138, 160, 176, 160, 138, 110];

export default async function HomePage() {
  const supabase = await createClient();
  const admin = createAdminClient();
  const [{ data: contentData }, { data: news }, { data: season }, info, registration] = await Promise.all([
    supabase.rpc("public_homepage_content"),
    supabase.from("news_posts").select("id, title, image_url, category, published_at").eq("is_published", true).order("published_at", { ascending: false }).limit(8),
    admin.from("seasons").select("id").eq("status", "current").maybeSingle(),
    getProgramInfo(admin),
    getOpenRegistration(admin),
  ]);
  const { data: enrolled } = season
    ? await admin.from("student_season_enrollments").select("circles(id, name)").eq("season_id", season.id).eq("status", "active")
    : { data: [] };
  const counts = new Map<string, number>();
  for (const e of enrolled ?? []) {
    const c = Array.isArray(e.circles) ? e.circles[0] : e.circles;
    if (c) counts.set(c.name, (counts.get(c.name) ?? 0) + 1);
  }
  const circles = sortCircles([...counts].map(([name, n]) => ({ name, n })));
  const content = contentData as unknown as HomepageContent | null;
  const old = (s?: string | null) => !s?.trim() || s.includes("ابن الجوزي");
  const photos = (news ?? []).filter((n) => n.image_url);

  return (
    <main className="id-page min-h-dvh">
      <TrialStrip />
      <header className="hd" style={{ paddingBottom: 0 }}>
        <Pattern />
        <div className="hb">
          <Art k="horizontal-sage" w={168} alt="مجمع الطرباق القرآني" />
          <span className="flex-1" />
          <Link href="/portal/login" className="btn g t">
            دخول
          </Link>
        </div>
        <div className="two items-center! gap-3.5! pt-5">
          <div className="lg:pb-11">
            <h1 style={{ fontSize: "clamp(38px, 10.5vw, 64px)", lineHeight: 1.22 }} className="whitespace-pre-line">
              {old(content?.hero_title) ? "رحلة الأنس\nمع القرآن الكريم" : content!.hero_title}
            </h1>
            <p className="mt-2.5 mb-[18px] text-[17px]">
              {old(content?.hero_subtitle) ? "حلقات للطلاب بعد صلاة العصر، من الأحد إلى الخميس، في مسجد الطرباق." : content!.hero_subtitle}
            </p>
            <div className="flex flex-wrap gap-2.5">
              <Link href="/portal/login" className="btn g">
                متابعة ابني
              </Link>
              <Link href="/leaderboard" className="btn" style={{ background: "rgb(255 255 255 / .16)" }}>
                لوحة الصدارة
              </Link>
            </div>
          </div>
          <div className="arches mx-auto w-full max-w-[620px] self-end pt-5" aria-hidden>
            {CIRCLES.map((c, k) => (
              <div key={c.i} className="ar" style={{ height: ARCHES[k] }}>
                <Arch w={48} h={ARCHES[k]} color={c.color} />
                <div className="in" style={{ justifyContent: "flex-start", paddingTop: [30, 38, 46, 52, 46, 38, 30][k] }}>
                  <Shamsa i={c.i} w={34} tone="w" />
                </div>
              </div>
            ))}
          </div>
        </div>
      </header>

      <div className="pad space-y-7">
        {registration && (
          <Link href={`/join/${registration.token}`} className="flex items-center gap-4 rounded-[22px] p-4" style={{ background: "var(--gold)" }}>
            <Icon name="سجل" size={40} />
            <span className="flex-1 leading-snug">
              <b className="block text-[19px]">التسجيل مفتوح</b>
              سجّل ابنك في أقل من دقيقة
            </span>
            <Go />
          </Link>
        )}
        {photos.length > 0 && (
          <Section title="آخر الصور من الحلقات">
            <div className="-mx-[18px] flex gap-3 overflow-x-auto px-[18px] no-scrollbar">
              {photos.map((n) => (
                <Link key={n.id} href={`/news/${n.id}`} className="shrink-0 overflow-hidden rounded-[22px] bg-white">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={n.image_url!} alt={n.title} loading="lazy" className="h-[210px] w-[270px] object-cover md:h-[260px] md:w-[340px]" />
                  <b className="block w-[270px] truncate px-4 py-3 md:w-[340px]">{n.title}</b>
                </Link>
              ))}
            </div>
          </Section>
        )}
        <div className="two">
          {!!news?.length && (
            <Section title="الأخبار">
              <div className="list">
                {news.map((n) => (
                  <Row
                    key={n.id}
                    href={`/news/${n.id}`}
                    start={<Sq icon={NEWS_ICON[n.category as keyof typeof NEWS_ICON] ?? "خبر"} />}
                    title={n.title}
                    sub={`${n.category}، ${hijriDate(n.published_at)}`}
                    end={<Go />}
                  />
                ))}
              </div>
            </Section>
          )}
          {circles.length > 0 && (
            <Section title={circles.length === 7 ? "الحلقات السبع" : "الحلقات"}>
              <div className="list">
                {circles.map((c) => {
                  const s = circleStyle(c.name);
                  return <Row key={c.name} start={<Shamsa i={s.i} w={44} />} title={s.short} sub={`${nStudents(c.n)}، بعد صلاة العصر`} />;
                })}
              </div>
            </Section>
          )}
        </div>
      </div>

      <footer className="hd text-center" style={{ padding: "28px 18px" }}>
        <Pattern />
        <Art k="primary-sage" w={150} alt="شعار المجمع" className="mx-auto block" style={{ marginInline: "auto" }} />
        <p className="sub mt-3">
          {info.mosque_name}
          {info.address && `، ${info.address}`}
        </p>
        {info.contact_phone && (
          <a href={`tel:${info.contact_phone}`} dir="ltr" className="lnk" style={{ color: "#fff" }}>
            {info.contact_phone}
          </a>
        )}
      </footer>
    </main>
  );
}
