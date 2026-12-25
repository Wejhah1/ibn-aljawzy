import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { createClient } from "@/lib/supabase/server";
import { getRoster, getPointsLog, getSeason } from "@/lib/roster";
import { getOpenDays } from "@/lib/days";
import { getDoc, listDocs } from "@/lib/docs";
import type { Application } from "@/lib/registration";
import type { Exam } from "@/lib/exam";
import { hijriFull, hijriWeekday, todayRiyadh } from "@/lib/date";
import { circleStyle, sortCircles } from "@/lib/id/circles";
import { fmt, nDaysA, nStudents } from "@/lib/id/words";
import type { IconName } from "@/lib/id/icons";
import { Arch, Art, Go, Head, Icon, Podium, Row, Section, Shamsa, Sq } from "@/components/id/ui";
import { HeadTools, SearchBar } from "@/components/layout/head-tools";
import { LogRow } from "./points/log-row";

const QUICK: [IconName | "COIN", string, string][] = [
  ["COIN", "امنح نقاطًا", "/admin/points"],
  ["باركود", "امسح البطاقات", "/admin/quick-ops"],
  ["طباعة", "شهادة أو بطاقة", "/admin/printing"],
  ["ختمة", "امنح وسامًا", "/admin/achievements"],
  ["طالب", "طالب جديد", "/admin/students/new"],
  ["تكبير", "لوحة الصدارة", "/admin/leaderboard"],
  ["اختبار", "يوم الاختبار", "/admin/exam"],
  ["صورة", "صورة بإطار", "/admin/frames"],
];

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

  const [roster, days, { today, log }, { count: notes }, { count: flags }, exam, apps] = await Promise.all([
    getRoster(db, season.id),
    getOpenDays(db, season.id),
    getPointsLog(db, season.id, 3),
    db.from("parent_notes").select("id", { count: "exact", head: true }).eq("sender", "parent").eq("is_read_by_admin", false),
    db.from("student_flags").select("id", { count: "exact", head: true }).eq("is_resolved", false),
    getDoc<Exam>(db, "exam", "current"),
    listDocs<Application>(db, "application"),
  ]);
  const day = days.today ?? days.last;
  const [{ data: att }, { data: absences }, ended] = await Promise.all([
    day ? db.from("attendance_records").select("student_id, program_day_id, status").eq("program_day_id", day.id) : Promise.resolve({ data: [] }),
    db.from("attendance_records").select("student_id, program_day_id, status").eq("season_id", season.id).eq("status", "absent"),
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
  const inNow = circles.reduce((a, c) => a + c.in, 0);
  const missed = new Map<string, number>();
  for (const a of absences ?? []) missed.set(a.student_id, (missed.get(a.student_id) ?? 0) + 1);
  const often = roster.filter((s) => (missed.get(s.id) ?? 0) >= 3).length;
  const newApps = apps.filter((a) => a.value.status === "new").length;
  const names = new Map(roster.map((s) => [s.id, s]));
  const top = [...roster].sort((a, b) => b.points - a.points).slice(0, 3);
  const left = Math.max(0, Math.round((Date.parse(season.end_date) - Date.parse(iso)) / 864e5));

  const need: ReactNode[] = [];
  const amber = { fg: "var(--amb)", bg: "var(--ambl)" };
  if (days.today) {
    const open = circles.filter((c) => c.marked < c.n);
    if (open.length)
      need.push(
        <Row
          key="att"
          href={`/admin/attendance${open.length === 1 ? `?circle=${open[0].id}` : ""}`}
          start={<Sq icon="جدول" {...amber} />}
          title={open.length === 1 ? `حلقة ${circleStyle(open[0].name).short} لم تكمل التحضير` : `${open.length === 2 ? "حلقتان" : `${open.length} حلقات`} لم تكمل التحضير`}
          sub={open.length <= 3 ? open.map((c) => `${circleStyle(c.name).short}، باقي ${nStudents(c.n - c.marked)}`).join("، ") : open.map((c) => circleStyle(c.name).short).join("، ")}
          end={<Go />}
        />
      );
    else {
      const wait = circles.filter((c) => !ended.some((e) => e.key.endsWith(c.id)));
      if (wait.length) need.push(<Row key="end" href="/admin/attendance?end=1" start={<Sq icon="وقت العصر" {...amber} />} title="اكتمل التحضير، ولم ينتهِ اليوم" sub="رسائل الغياب تنتظر إنهاء اليوم" end={<Go />} />);
    }
  }
  if (newApps) need.push(<Row key="reg" href="/admin/registration" start={<Sq icon="سجل" fg="#12392B" bg="#DDB465" />} title={newApps === 1 ? "طلب تسجيل جديد" : `${newApps} طلبات تسجيل`} sub="ينتظر ردك" end={<Go />} />);
  if (exam?.date && !exam.over) need.push(<Row key="exam" href="/admin/exam" start={<Sq icon="اختبار" fg="#12392B" bg="#DDB465" />} title={exam.date <= iso ? "الاختبار يجري الآن" : "الاختبار الشهري قريب"} sub={hijriWeekday(exam.date)} end={<Go />} />);
  if (notes) need.push(<Row key="notes" href="/admin/students" start={<Sq icon="رسالة" />} title={notes === 1 ? "رسالة من ولي أمر" : notes === 2 ? "رسالتان من أولياء الأمور" : `${notes} رسائل من أولياء الأمور`} sub="لم تُقرأ بعد، تجدها في الجرس" end={<Go />} />);
  if (often) need.push(<Row key="abs" href="/admin/absence-search" start={<Sq icon="غائب" fg="var(--red)" bg="var(--redl)" />} title={`${nStudents(often)} ${often === 1 ? "غاب" : "غابوا"} 3 أيام فأكثر`} sub="هذا الفصل" end={<Go />} />);
  if (flags) need.push(<Row key="flags" href="/admin/students" start={<Sq icon="علامة" fg="var(--red)" bg="var(--redl)" />} title={flags === 1 ? "علامة مفتوحة على طالب" : `${flags} علامات مفتوحة على الطلاب`} sub="أغلقها من ملف الطالب بعد المتابعة" end={<Go />} />);

  return (
    <>
      <Head title="السلام عليكم" sub={`${hijriFull(iso)}، ${left ? `وباقي ${nDaysA(left)} على نهاية الفصل` : "وهذا آخر الفصل"}`} round actions={<HeadTools search={false} />}>
        <SearchBar />
      </Head>
      <main className="pad">
        <div className="qk">
          {QUICK.map(([ic, t, href]) => (
            <Link key={t} href={href} prefetch={false} className={ic === "COIN" ? "g" : undefined}>
              {ic === "COIN" ? <Art k="COIN" w={38} /> : <Icon name={ic} size={34} />}
              {t}
            </Link>
          ))}
        </div>
        <div className="mt-[26px] grid gap-[26px] xl:grid-cols-[1.4fr_1fr] xl:items-start">
          <div className="grid gap-[26px]">
            <Section title="يحتاج منك إجراء">
              {need.length ? (
                <div className="list">{need}</div>
              ) : (
                <div className="flex items-center gap-3.5 rounded-[22px] px-[18px] py-4" style={{ background: "var(--grnl)", color: "var(--grn)" }}>
                  <Icon name="صح" size={36} />
                  <b className="text-[18px]">لا شيء ينتظرك الآن</b>
                </div>
              )}
            </Section>
            <Section
              title={`${inNow} حاضر من ${roster.length}`}
              link={
                <Link href="/admin/attendance" className="lnk">
                  كشف الحضور
                </Link>
              }
            >
              {!days.today && day && <p className="-mt-2 mb-3 text-[15px]" style={{ color: "var(--soft)" }}>اليوم إجازة، وهذا حضور {hijriWeekday(day.date)}</p>}
              <div className="arches">
                {circles.slice(0, 7).map((c) => {
                  const s = circleStyle(c.name);
                  const none = c.marked === 0;
                  const q = c.in / c.n;
                  const h = none ? 74 : 46 + q * 92;
                  return (
                    <Link key={c.id} href={`/admin/attendance?circle=${c.id}`} prefetch={false} aria-label={`${s.short}، ${none ? "لم يُحضَّر" : `${Math.round(q * 100)}%`}`}>
                      <span className="ar" style={{ height: h }}>
                        <Arch w={48} h={h} color={none ? "#C9D5C8" : s.color} />
                        <span className="in">
                          <Shamsa i={s.i} w={26} tone="w" />
                          {none ? "—" : `${Math.round(q * 100)}%`}
                        </span>
                      </span>
                      {s.short}
                    </Link>
                  );
                })}
              </div>
            </Section>
          </div>
          <div className="grid gap-[26px]">
            <Section
              title="نقاط اليوم"
              link={
                <Link href="/admin/points?tab=log" className="lnk">
                  السجل
                </Link>
              }
            >
              <div className="coin">
                <div className="bgs">
                  <Art k="SH2" w={300} />
                </div>
                <div className="flex items-center gap-4">
                  <Art k="COIN" w={84} />
                  <span className="leading-snug">
                    <b className="text-[42px]" style={{ color: "var(--gold)", lineHeight: 1.15 } as CSSProperties}>
                      {fmt(today)}
                    </b>
                    <br />
                    نقطة كسبها الطلاب اليوم
                  </span>
                </div>
                <Link href="/admin/points" className="btn g w mt-4">
                  امنح نقاطًا
                </Link>
              </div>
              {log.length > 0 && (
                <div className="list mt-2.5">
                  {log.map((l) => (
                    <LogRow key={l.id} l={l} name={names.get(l.studentId)?.name ?? "طالب سابق"} />
                  ))}
                </div>
              )}
            </Section>
            {(top[0]?.points ?? 0) > 0 && (
              <Section
                title="أبطال الفصل"
                link={
                  <Link href="/admin/leaderboard" className="lnk">
                    اللوحة كاملة
                  </Link>
                }
              >
                <div className="rounded-[24px] bg-white px-3.5 pt-[18px]">
                  <Podium top={top.map((s) => ({ name: s.name.split(" ").slice(0, 2).join(" "), circle: circleStyle(s.circle).i, value: fmt(s.points) }))} />
                </div>
              </Section>
            )}
          </div>
        </div>
      </main>
    </>
  );
}
