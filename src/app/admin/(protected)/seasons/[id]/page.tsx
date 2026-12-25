import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getDoc, listDocs } from "@/lib/docs";
import { getAttendance, getStudyDays } from "@/lib/days";
import { getRoster, getSeason, type SeasonMark } from "@/lib/roster";
import type { Exam } from "@/lib/exam";
import { hijriDate, hijriFull, hijriWeekday, todayRiyadh } from "@/lib/date";
import { circleRef, circleStyle, fullCircle, sortCircles } from "@/lib/id/circles";
import { paperBoard } from "@/lib/id/boards";
import { balance, firstName, fmt, nStudents } from "@/lib/id/words";
import { Go, Head, Row, Section, ShamsaSmall, Sq } from "@/components/id/ui";
import { BoardActions, BoardView } from "@/components/id/board";
import { HeadTools } from "@/components/layout/head-tools";
import { StudentReportPicker } from "../../reports/student-report-picker";
import { SeasonActions } from "../season-actions";
import { seasonState, STATE_LABEL } from "../state";

/** المستأذن لا يُحسب عليه، كما في التقارير */
const rate = (L: string[]) => {
  const n = L.filter((s) => s !== "excused").length;
  return n ? Math.round((L.filter((s) => s === "present" || s === "late").length / n) * 100) : null;
};

/** موسم واحد بنتائجه وتقاريره، سواء كان الحالي أو سابقًا */
export default async function SeasonPage({ params }: PageProps<"/admin/seasons/[id]">) {
  const { id } = await params;
  const db = await createClient();
  const [season, { data: row }, mark] = await Promise.all([getSeason(db, id), db.from("seasons").select("weekly_off_days").eq("id", id).maybeSingle(), getDoc<SeasonMark>(db, "season", id)]);
  if (!season || !row) notFound();
  const iso = todayRiyadh();
  const state = seasonState(season, mark ?? undefined, iso);
  const actions = { ...season, weekly_off_days: row.weekly_off_days, state, carry: !!mark?.carry };
  const head = <Head title={season.name} sub={`${hijriDate(season.start_date)} إلى ${hijriDate(season.end_date)}`} back="/admin/seasons" actions={<HeadTools />} />;
  if (state === "ready")
    return (
      <>
        {head}
        <main className="pad">
          <section className="wcard mx-auto grid max-w-[560px] gap-4" style={{ padding: 20 }}>
            <p>هذا الموسم جاهز ولم يبدأ.{actions.carry && " حين تبدؤه ينتقل إليه الطلاب كما هم وقتها."}</p>
            <SeasonActions season={actions} />
          </section>
        </main>
      </>
    );

  const [roster, all, exams, latest, { count: monthly }] = await Promise.all([
    getRoster(db, id, undefined, season.past),
    getStudyDays(db, id),
    listDocs<Exam>(db, "exam", { from: season.start_date, to: season.end_date }),
    getDoc<Exam>(db, "exam", "current"),
    db.from("monthly_results").select("id", { count: "exact", head: true }).eq("season_id", id),
  ]);
  const days = all.filter((d) => d.date <= iso);
  const att = await getAttendance(db, days);
  const circleOf = new Map(roster.map((s) => [s.id, s.circleId]));
  const byDay = new Map<string, string[]>();
  const byCircle = new Map<string, string[]>();
  for (const a of att) {
    const c = circleOf.get(a.student_id);
    if (c === undefined) continue;
    byDay.set(a.program_day_id, [...(byDay.get(a.program_day_id) ?? []), a.status]);
    if (c) byCircle.set(c, [...(byCircle.get(c) ?? []), a.status]);
  }
  const total = rate([...byDay.values()].flat());
  const circles = sortCircles([...new Map(roster.filter((s) => s.circleId && s.circle).map((s) => [s.circleId!, { id: s.circleId!, name: s.circle! }])).values()]);
  const top = [...roster].filter((s) => s.points > 0).sort((a, b) => b.points - a.points || a.name.localeCompare(b.name, "ar")).slice(0, 10);
  const two = (n: string) => n.split(" ").slice(0, firstName(n).includes(" ") ? 3 : 2).join(" ");
  const paper = paperBoard(top.map((s) => ({ name: two(s.name), circle: circleRef(s.circle), points: s.points })), season.name, "أبطال الموسم", "بارك الله فيهم، ونلتقي في موسم جديد.");
  const tests = [...new Set([...exams.filter((e) => e.value.over).map((e) => e.key), ...(latest?.over && latest.date >= season.start_date && latest.date <= season.end_date ? [latest.date] : [])])].sort().reverse();
  const view = (q: string) => `/admin/reports/view?${q}&season=${id}`;
  const numbers = [
    [fmt(roster.length), "طالب"],
    [`${days.length}${days.length < all.length ? ` من ${all.length}` : ""}`, "يوم دراسة"],
    [total === null ? "لا يوجد" : `${total}%`, "الحضور"],
    [fmt(roster.reduce((a, s) => a + s.points, 0)), "نقطة"],
  ];

  return (
    <>
      {head}
      <main className="pad">
        <div className="two">
          <div className="grid gap-[26px]">
            <section className="wcard grid gap-5" style={{ padding: 20 }}>
              <h2 className="text-[20px] font-bold">{STATE_LABEL[state]}</h2>
              <dl className="grid grid-cols-2 gap-x-3 gap-y-4 min-[560px]:grid-cols-4">
                {numbers.map(([n, t]) => (
                  <div key={t} className="flex flex-col-reverse leading-snug">
                    <dt style={{ color: "var(--soft)" }}>{t}</dt>
                    <dd className="text-[24px] font-bold" style={{ color: "var(--c)" }}>
                      {n}
                    </dd>
                  </div>
                ))}
              </dl>
              <SeasonActions season={actions} gaps={days.filter((d) => !byDay.has(d.id)).map((d) => hijriWeekday(d.date))} />
            </section>
            <Section title="تقارير الموسم">
              <div className="list">
                <Row start={<Sq icon="طباعة" />} title="كشف الموسم كاملًا" sub="حضور كل طالب ونقاطه" href={`/admin/reports/print?season=${id}`} end={<Go />} />
                <Row start={<Sq icon="تقرير" />} title="التقارير الشهرية" sub="تبدأ من آخر شهر، وترجع إلى ما قبله" href={view("scope=all&kind=month")} end={<Go />} />
                <Row start={<Sq icon="تقرير" />} title="التقارير الأسبوعية" sub="تبدأ من آخر أسبوع، وترجع إلى ما قبله" href={view("scope=all&kind=week")} end={<Go />} />
                {tests.map((d) => (
                  <Row key={d} start={<Sq icon="اختبار" />} title="نتائج الاختبار الشهري" sub={hijriFull(d)} href={view(`scope=all&kind=exam&at=${d}`)} end={<Go />} />
                ))}
                {!!monthly && <Row start={<Sq icon="جزء" />} title="النتائج الشهرية" sub="المرفوعة من ملف" href={`/admin/monthly-results?season=${id}`} end={<Go />} />}
                <Row start={<Sq icon="تكريم" />} title="الشهادات والبطاقات" sub="لطلاب هذا الموسم" href={`/admin/printing?season=${id}`} end={<Go />} />
              </div>
            </Section>
            {circles.length > 0 && (
              <Section title="الحلقات">
                <div className="list">
                  {circles.map((c) => {
                    const r = rate(byCircle.get(c.id) ?? []);
                    return (
                      <Row key={c.id} start={<ShamsaSmall i={circleStyle(c.name).i} w={42} />} title={fullCircle(c.name)} sub={`${nStudents(roster.filter((s) => s.circleId === c.id).length)}${r === null ? "" : `، الحضور ${r}%`}`} href={view(`scope=circle&id=${c.id}&kind=month`)} end={<Go />} />
                    );
                  })}
                </div>
              </Section>
            )}
          </div>
          <div className="grid gap-[26px]">
            {top.length > 2 && (
              <Section title="أبطال الموسم">
                <div className="shw">
                  <BoardView board={paper} className="off" />
                </div>
                <BoardActions boards={[paper]} name={`أبطال ${season.name}`} className="mt-2.5" />
                <details className="mt-2.5">
                  <summary className="lnk cursor-pointer">العشرة الأوائل</summary>
                  <div className="list mt-1">
                    {top.map((s, k) => (
                      <Row key={s.id} href={`/admin/students/${s.id}`} start={<b className="w-6">{k + 1}</b>} title={s.name} sub={s.circle ? circleStyle(s.circle).short : undefined} end={<b>{balance(s.points)}</b>} />
                    ))}
                  </div>
                </details>
              </Section>
            )}
            {roster.length > 0 && (
              <Section title="تقرير طالب">
                <StudentReportPicker season={id} students={roster.map(({ id: sid, code, name, circleId, circle }) => ({ id: sid, code, name, circleId, circle }))} />
              </Section>
            )}
            {days.length > 0 && (
              <Section title="الحضور يومًا بيوم">
                <details className="wcard" style={{ padding: "6px 18px" }}>
                  <summary className="lnk w-full cursor-pointer">اعرض الأيام</summary>
                  {[...days].reverse().map((d) => {
                    const L = byDay.get(d.id);
                    return <Row key={d.id} href={L ? `/admin/reports/print?season=${id}&from=${d.date}&to=${d.date}` : undefined} title={hijriWeekday(d.date)} end={<b>{L ? `${rate(L) ?? 0}%` : "بلا تحضير"}</b>} />;
                  })}
                </details>
              </Section>
            )}
          </div>
        </div>
      </main>
    </>
  );
}
