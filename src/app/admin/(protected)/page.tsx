import Link from "next/link";
import type { ReactNode } from "react";
import { createClient } from "@/lib/supabase/server";
import { getRoster, getPointsLog, getSeason } from "@/lib/roster";
import { getOpenDays } from "@/lib/days";
import { getDoc, listDocs } from "@/lib/docs";
import type { Application } from "@/lib/registration";
import type { Exam } from "@/lib/exam";
import { hijriFull, hijriWeekday, todayRiyadh } from "@/lib/date";
import { circleStyle, sortCircles } from "@/lib/id/circles";
import { balance } from "@/lib/id/words";
import { Arch, Art, Go, Head, Icon, Row, Section, Shamsa, Sq } from "@/components/id/ui";
import { HeadTools, SearchBar } from "@/components/layout/head-tools";

/** الرئيسية لعمل اليوم فقط: تحضير اليوم، ثم النقاط، ثم ما ينتظر ردًا إن وُجد. وكل ما سواه في «المزيد». */
export default async function DashboardPage() {
  const db = await createClient();
  const season = await getSeason(db);
  const iso = todayRiyadh();
  if (!season)
    return (
      <>
        <Head title="السلام عليكم" sub={hijriFull(iso)} round actions={<HeadTools search={false} />} />
        <main className="pad">
          <p className="wcard text-center">
            لا يوجد فصل حالي.{" "}
            <Link href="/admin/seasons" className="lnk">
              ابدأ فصلًا جديدًا
            </Link>
          </p>
        </main>
      </>
    );

  const [roster, days, { today: points }, exam, apps] = await Promise.all([
    getRoster(db, season.id),
    getOpenDays(db, season.id),
    getPointsLog(db, season.id, 1),
    getDoc<Exam>(db, "exam", "current"),
    listDocs<Application>(db, "application"),
  ]);
  const day = days.today ?? days.last;
  const [{ data: att }, ended] = await Promise.all([
    day ? db.from("attendance_records").select("student_id, program_day_id, status").eq("program_day_id", day.id) : Promise.resolve({ data: [] }),
    day ? listDocs(db, "day_end", { prefix: `${day.date}:` }) : Promise.resolve([]),
  ]);
  const status = new Map((att ?? []).map((a) => [a.student_id, a.status]));
  const byCircle = new Map<string, { id: string; name: string; n: number; in: number; marked: number }>();
  for (const s of roster) {
    if (!s.circleId || !s.circle) continue;
    const c = byCircle.get(s.circleId) ?? { id: s.circleId, name: s.circle, n: 0, in: 0, marked: 0 };
    const st = status.get(s.id);
    c.n++;
    if (st) c.marked++;
    if (st === "present" || st === "late") c.in++;
    byCircle.set(s.circleId, c);
  }
  const circles = sortCircles([...byCircle.values()]);
  const total = circles.reduce((a, c) => a + c.n, 0);
  const inNow = circles.reduce((a, c) => a + c.in, 0);
  const newApps = apps.filter((a) => a.value.status === "new").length;

  // خطوة واحدة في كل وقت: حضّر، ثم أنهِ اليوم
  const open = circles.filter((c) => c.marked < c.n);
  const started = circles.some((c) => c.marked > 0);
  const waiting = circles.filter((c) => !ended.some((e) => e.key.endsWith(c.id)));
  const left = open.length === 1 ? `باقي حلقة ${circleStyle(open[0].name).short}` : open.length === 2 ? "باقي حلقتان" : `باقي ${open.length} ${open.length > 10 ? "حلقة" : "حلقات"}`;
  const step = !circles.length
    ? null
    : open.length
      ? { title: started ? left : "لم يبدأ التحضير", cta: started ? "أكمل التحضير" : "ابدأ التحضير", href: `/admin/attendance${open.length === 1 ? `?circle=${open[0].id}` : ""}` }
      : waiting.length
        ? { title: "اكتمل التحضير", cta: "أنهِ اليوم", href: "/admin/attendance?end=1" }
        : { title: "انتهى اليوم", cta: "", href: "/admin/attendance" };

  const need: ReactNode[] = [];
  if (exam?.date && !exam.over && exam.date <= iso) need.push(<Row key="exam" href="/admin/exam" start={<Sq icon="اختبار" fg="#12392B" bg="#DDB465" />} title="الاختبار يجري الآن" sub={hijriWeekday(exam.date)} end={<Go />} />);
  if (newApps) need.push(<Row key="reg" href="/admin/registration" start={<Sq icon="سجل" fg="#12392B" bg="#DDB465" />} title={newApps === 1 ? "طلب تسجيل جديد" : newApps === 2 ? "طلبا تسجيل" : `${newApps} ${newApps > 10 ? "طلبًا" : "طلبات"} للتسجيل`} end={<Go />} />);

  return (
    <>
      <Head title="السلام عليكم" sub={hijriFull(iso)} round actions={<HeadTools search={false} />}>
        <SearchBar />
      </Head>
      <main className="pad">
        <div className="mx-auto grid max-w-[720px] gap-3.5">
          {days.today && step ? (
            <section className="wcard" style={{ padding: 20 }} aria-label="تحضير اليوم">
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-[22px] font-bold leading-snug">{step.title}</h2>
                {step.cta ? (
                  started && (
                    <span className="flex-none text-[15px]" style={{ color: "var(--soft)" }}>
                      حضر <b style={{ color: "var(--deep)" }}>{inNow}</b> من {total}
                    </span>
                  )
                ) : (
                  <Icon name="صح" size={30} />
                )}
              </div>
              {!step.cta && (
                <p className="text-[15px]" style={{ color: "var(--soft)" }}>
                  حضر {inNow} من {total}
                </p>
              )}
              <div className="arches -mx-3.5 mt-4 max-md:gap-1!">
                {circles.slice(0, 7).map((c) => {
                  const s = circleStyle(c.name);
                  const none = c.marked === 0;
                  const q = c.in / c.n;
                  const h = none ? 74 : 60 + q * 50;
                  return (
                    <Link key={c.id} href={`/admin/attendance?circle=${c.id}`} prefetch={false} aria-label={`${s.short}، ${none ? "لم تُحضَّر" : `حضر ${c.in} من ${c.n}`}`}>
                      <span className="ar" style={{ height: h }}>
                        <Arch w={48} h={h} color={none ? "#C9D5C8" : s.color} />
                        <span className="in max-[374px]:text-[12px]!">
                          <Shamsa i={s.i} w={24} tone="w" />
                          {none ? "—" : `${Math.round(q * 100)}%`}
                        </span>
                      </span>
                      <span className="max-[374px]:min-h-[2.7em]">{s.short}</span>
                    </Link>
                  );
                })}
              </div>
              {step.cta && (
                <Link href={step.href} className="btn w mt-5" style={{ minHeight: 56, fontSize: 18 }}>
                  {step.cta}
                </Link>
              )}
            </section>
          ) : (
            <section className="wcard" style={{ padding: 20 }}>
              <h2 className="text-[22px] font-bold leading-snug">اليوم إجازة</h2>
              {day && (
                <Link href={`/admin/attendance?day=${day.id}`} className="lnk mt-1 inline-flex min-h-[44px] items-center">
                  كشف {hijriWeekday(day.date)}
                </Link>
              )}
            </section>
          )}

          <Link href="/admin/points" className="coin flex items-center gap-4" style={{ padding: "16px 20px" }}>
            <div className="bgs">
              <Art k="SH2" w={300} />
            </div>
            <Art k="COIN" w={60} />
            <span className="flex-1 leading-snug">
              <b className="block text-[21px]" style={{ color: "var(--gold)" }}>
                امنح نقاطًا
              </b>
              <span className="text-[15px]">{points ? `كسب الطلاب اليوم ${balance(points)}` : "لم تُمنح نقاط اليوم"}</span>
            </span>
            <Go />
          </Link>
        </div>

        {need.length > 0 && (
          <Section title="ينتظر ردك" className="mx-auto mt-[26px] max-w-[720px]">
            <div className="list">{need}</div>
          </Section>
        )}
      </main>
    </>
  );
}
