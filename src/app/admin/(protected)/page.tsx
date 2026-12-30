import Link from "next/link";
import type { ReactNode } from "react";
import { createClient } from "@/lib/supabase/server";
import { getRoster, getPointsLog, getSeason, type SeasonMark } from "@/lib/roster";
import { getOpenDays } from "@/lib/days";
import { getDoc, listDocs } from "@/lib/docs";
import type { Application } from "@/lib/registration";
import type { Exam } from "@/lib/exam";
import { hijriFull, hijriWeekday, todayRiyadh } from "@/lib/date";
import { circleStyle, circleTitle, isMorning, sortCircles } from "@/lib/id/circles";
import { makeupBoth } from "@/lib/id/english";
import { buildWaMeLink } from "@/lib/whatsapp";
import { getProgramInfo } from "@/lib/settings";
import { nPages, owedText } from "@/lib/plan";
import { getPlans, makeupMessage } from "@/lib/plan-data";
import { balance, count, firstName, nStudents, shortName } from "@/lib/id/words";
import { Arch, Art, Go, Head, Icon, Row, Section, Shamsa, Sq } from "@/components/id/ui";
import { HeadTools, SearchBar } from "@/components/layout/head-tools";

/** الرئيسية لعمل اليوم فقط: تحضير اليوم، ثم المطلوب الآن إن وُجد، ثم النقاط. وكل ما سواه في «المزيد». */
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
            لا يوجد موسم حالي.{" "}
            <Link href="/admin/seasons?new=1" className="lnk">
              ابدأ موسمًا جديدًا
            </Link>
          </p>
        </main>
      </>
    );

  const [roster, days, log, exam, apps, { data: teachers }, { data: notes }, marks, { data: later }, plans, info] = await Promise.all([
    getRoster(db, season.id),
    getOpenDays(db, season.id),
    getPointsLog(db, season.id, 1),
    getDoc<Exam>(db, "exam", "current"),
    listDocs<Application>(db, "application"),
    db.from("circles").select("id, teacher_name, teacher_phone, created_at"),
    db.from("parent_notes").select("id, student_id, message, created_at").eq("sender", "parent").eq("is_read_by_admin", false).order("created_at", { ascending: false }).limit(50),
    listDocs<SeasonMark>(db, "season"),
    db.from("seasons").select("id").eq("status", "archived").gt("start_date", iso).limit(1),
    getPlans(db, season, iso),
    getProgramInfo(db),
  ]);
  const points = log.today(new Set(roster.filter((s) => isMorning(s.circle)).map((s) => s.id)));
  // أكثر من عليهم تعويض، ومع كل واحد رسالة جاهزة لأهله
  const owing = roster
    .map((s) => ({ s, ...plans.owe(s.id) }))
    .filter((x) => x.h + x.m > 0)
    .sort((a, b) => b.h + b.m - a.h - a.m);
  // انتهت أيامه ولم يُنهَ، أو أُنهي وبقي معروضًا حتى يبدأ غيره
  const over = season.ended || season.end_date < iso;
  const ready = marks.find((m) => m.value.carry)?.key ?? later?.[0]?.id;
  const day = days.today ?? days.last;
  // آخر يوم مضى قبل اليوم: نذكّر به إن بقي ناقصًا
  const prev = days.past.filter((d) => d.date < iso).at(-1);
  const [{ data: att }, ended, { data: prevAtt }, prevEnded] = await Promise.all([
    day ? db.from("attendance_records").select("student_id, program_day_id, status").eq("program_day_id", day.id) : Promise.resolve({ data: [] }),
    day ? listDocs(db, "day_end", { prefix: `${day.date}:` }) : Promise.resolve([]),
    prev ? db.from("attendance_records").select("student_id, program_day_id, status").eq("program_day_id", prev.id) : Promise.resolve({ data: [] }),
    prev ? listDocs(db, "day_end", { prefix: `${prev.date}:` }) : Promise.resolve([]),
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
  const every = sortCircles([...byCircle.values()]);
  // الصباحية لها بطاقتها، فلا تختلط بأرقام العصر
  const circles = every.filter((c) => !isMorning(c.name));
  const dawn = every.filter((c) => isMorning(c.name));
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

  // المطلوب الآن: كل سطر شيء ناقص، ومعه ما يُنهيه. الحلقات لا تُعدّ متأخرة قبل وقتها.
  const need: ReactNode[] = [];
  const amber = { fg: "var(--amb)", bg: "var(--ambl)" };
  const hour = Number(new Date().toLocaleString("en-US", { hour: "numeric", hourCycle: "h23", timeZone: "Asia/Riyadh" }));
  // الصباحية تُعدّ متأخرة من الظهر
  const lateDawn = days.today && hour >= 12 ? dawn.filter((c) => c.marked < c.n || !ended.some((e) => e.key.endsWith(c.id))) : [];
  const lateNow = started || hour >= 16 ? (open.length ? open : hour >= 19 ? waiting : []) : [];
  if (days.today && (lateNow.length || lateDawn.length)) {
    const late = [...lateDawn, ...lateNow];
    // سطر «وحلقات أخرى» لا يستحق مكانه إن بقيت حلقة واحدة
    const shown = late.length > 5 ? 4 : late.length;
    for (const c of late.slice(0, shown)) {
      const t = teachers?.find((x) => x.id === c.id);
      const name = circleStyle(c.name).short;
      const full = c.marked >= c.n;
      const what = full ? "لم يُنهِ اليوم" : c.marked ? `باقي ${nStudents(c.n - c.marked)}` : "لم يحضّر حتى الآن";
      const ask = full ? "نأمل إنهاء اليوم من شاشة المعلم حتى تُرسل رسائل الغياب" : c.marked ? "نأمل إكمال تحضير الطلاب من شاشة المعلم" : "نأمل تحضير الطلاب من شاشة المعلم";
      need.push(
        <Row
          key={c.id}
          href={t?.teacher_phone ? undefined : `/admin/attendance?circle=${c.id}`}
          start={
            <span className="sq" style={{ background: circleStyle(c.name).tint }}>
              <Shamsa i={circleStyle(c.name).i} w={30} />
            </span>
          }
          title={circleTitle(name)}
          sub={t?.teacher_name ? `${t.teacher_name}، ${what}` : what}
          end={
            t?.teacher_phone ? (
              <a href={buildWaMeLink(t.teacher_phone, `السلام عليكم ورحمة الله وبركاته\n${ask}، ${circleTitle(name)}.\nجزاكم الله خيرًا`)} target="_blank" rel="noopener noreferrer" className="btn t s flex-none" aria-label={`ذكّر معلم ${circleTitle(name)} في واتساب`}>
                <Icon name="رسالة" size={18} />
                ذكّره
              </a>
            ) : (
              <Go />
            )
          }
        />
      );
    }
    if (late.length > shown) need.push(<Row key="more" href="/admin/attendance" start={<Sq icon="جدول" {...amber} />} title={late.length - shown === 2 ? "وحلقتان أخريان" : `و${late.length - shown} حلقات أخرى`} end={<Go />} />);
  }
  if (prev && !season.ended) {
    const seen = new Set((prevAtt ?? []).map((a) => a.student_id));
    // حلقة أُنشئت بعد ذلك اليوم لا يُطلب لها تحضيره
    const then = every.filter((c) => (teachers?.find((t) => t.id === c.id)?.created_at ?? "").slice(0, 10) <= prev.date);
    const short = then.filter((c) => roster.some((s) => s.circleId === c.id && !seen.has(s.id)));
    const unsent = then.filter((c) => !prevEnded.some((e) => e.key.endsWith(c.id)));
    const L = short.length ? short : unsent;
    const n = L.length === 1 ? circleTitle(circleStyle(L[0].name).short) : L.length === 2 ? "حلقتان" : `${L.length} ${L.length > 10 ? "حلقة" : "حلقات"}`;
    if (L.length)
      need.push(
        <Row
          key="prev"
          href={`/admin/attendance?day=${prev.id}${L.length === 1 && (short.length || isMorning(L[0].name)) ? `&circle=${L[0].id}` : ""}${short.length ? "" : "&end=1"}`}
          start={<Sq icon="جدول" {...amber} />}
          title={short.length ? `تحضير ${hijriWeekday(prev.date)} ناقص` : `لم ينتهِ ${hijriWeekday(prev.date)}`}
          sub={short.length ? n : `${n}، ورسائل الغياب لم تُرسل`}
          end={<Go />}
        />
      );
  }
  if (!season.ended && exam?.date && !exam.over && exam.date <= iso) need.push(<Row key="exam" href="/admin/exam" start={<Sq icon="اختبار" fg="#12392B" bg="#DDB465" />} title="الاختبار يجري الآن" sub={hijriWeekday(exam.date)} end={<Go />} />);
  if (newApps) need.push(<Row key="reg" href="/admin/registration" start={<Sq icon="سجل" fg="#12392B" bg="#DDB465" />} title={newApps === 1 ? "طلب تسجيل جديد" : newApps === 2 ? "طلبا تسجيل" : `${newApps} ${newApps > 10 ? "طلبًا" : "طلبات"} للتسجيل`} end={<Go />} />);

  const wrote = [...new Map((notes ?? []).map((x) => [x.student_id, x])).values()].flatMap((x) => {
    const s = roster.find((o) => o.id === x.student_id);
    return s ? [{ s, message: x.message }] : [];
  });
  for (const { s, message } of wrote.slice(0, 2))
    need.push(<Row key={`note${s.id}`} href={`/admin/messages/${s.id}`} start={<Sq icon="رسالة" />} title={`رسالة من ولي أمر ${shortName(s.name)}`} sub={<span className="line-clamp-1">{message}</span>} end={<Go />} />);
  if (wrote.length > 2) need.push(<Row key="notes" href="/admin/messages" start={<Sq icon="رسالة" />} title="كل الرسائل" sub={`${count(wrote.length, "محادثة", "محادثتان", "محادثات", "محادثة")} لم تُقرأ`} end={<Go />} />);

  return (
    <>
      <Head title="السلام عليكم" sub={hijriFull(iso)} round actions={<HeadTools search={false} />}>
        <SearchBar />
      </Head>
      <main className="pad">
        <div className="mx-auto grid max-w-[720px] gap-3.5">
          {over ? (
            <section className="wcard grid gap-2.5" style={{ padding: 20 }}>
              <h2 className="text-[22px] font-bold leading-snug">{season.ended ? "انتهى الموسم" : "انتهت أيام الموسم"}</h2>
              <p style={{ color: "var(--soft)" }}>{season.ended ? `نتائج «${season.name}» محفوظة، والتحضير متوقف حتى يبدأ موسم جديد.` : `كان آخر يوم ${hijriWeekday(season.end_date)}. إن اكتمل التحضير والنقاط فأنهِ الموسم.`}</p>
              {season.ended ? (
                <Link href={ready ? `/admin/seasons/${ready}` : "/admin/seasons?new=1"} className="btn w mt-2">
                  ابدأ الموسم الجديد
                </Link>
              ) : (
                <Link href={`/admin/seasons/${season.id}`} className="btn w mt-2">
                  راجعه وأنهِه
                </Link>
              )}
              {season.ended && (
                <Link href={`/admin/seasons/${season.id}`} className="btn s w">
                  النتائج والتقارير
                </Link>
              )}
            </section>
          ) : days.today && step ? (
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
              <h2 className="text-[22px] font-bold leading-snug">{day ? "اليوم إجازة" : "لم يبدأ الموسم بعد"}</h2>
              {!day && days.next && <p style={{ color: "var(--soft)" }}>أول يوم {hijriWeekday(days.next.date)}</p>}
              {day && (
                <Link href={`/admin/attendance?day=${day.id}`} className="lnk mt-1 inline-flex min-h-[44px] items-center">
                  كشف {hijriWeekday(day.date)}
                </Link>
              )}
            </section>
          )}

          {!over &&
            days.today &&
            dawn.map((c) => {
              const s = circleStyle(c.name);
              const done = ended.some((e) => e.key.endsWith(c.id));
              return (
                <Link key={c.id} href={`/admin/attendance?circle=${c.id}`} className="wcard flex items-center gap-3.5" style={{ background: s.tint }}>
                  <Shamsa i={s.i} w={52} />
                  <span className="flex-1 leading-snug">
                    <b className="block text-[18px]">{circleTitle(s.short)}</b>
                    {!c.marked ? "لم تُحضَّر بعد" : `حضر ${c.in} من ${c.n}${done ? "، وانتهى يومها" : c.marked < c.n ? `، وباقي ${nStudents(c.n - c.marked)}` : ""}`}
                  </span>
                  <Go />
                </Link>
              );
            })}

          {need.length > 0 && (
            <Section title="مطلوب الآن" className="my-3">
              <div className="list">{need}</div>
            </Section>
          )}

          {!season.ended && owing.length > 0 && (
            <Section
              title="أكثر من عليهم تعويض"
              className="my-3"
              link={
                <Link href="/admin/plan?tab=owe" prefetch={false} className="lnk">
                  {owing.length > 3 ? `الكل، ${owing.length}` : "الكل"}
                </Link>
              }
            >
              <div className="list">
                {owing.slice(0, 3).map(({ s, h, m }) => (
                  <Row
                    key={s.id}
                    start={
                      <span className="sq" style={{ background: circleStyle(s.circle).tint }}>
                        <Shamsa i={circleStyle(s.circle).i} w={30} />
                      </span>
                    }
                    title={shortName(s.name)}
                    sub={h && m ? `${nPages(h + m)}: ${owedText(h, m)}` : owedText(h, m)}
                    end={
                      s.phone && (
                        <a href={buildWaMeLink(s.phone, makeupBoth(s.circle, firstName(s.name), h, m, makeupMessage(firstName(s.name), owedText(h, m), info.program_name)))} target="_blank" rel="noopener noreferrer" className="btn t s flex-none" aria-label={`راسل ولي أمر ${s.name}`}>
                          <Icon name="رسالة" size={18} />
                          راسله
                        </a>
                      )
                    }
                  />
                ))}
              </div>
            </Section>
          )}

          {!season.ended && <Link href="/admin/points" className="coin flex items-center gap-4" style={{ padding: "16px 20px" }}>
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
          </Link>}
        </div>
      </main>
    </>
  );
}
