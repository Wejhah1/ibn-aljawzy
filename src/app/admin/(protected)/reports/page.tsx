import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { getRoster, getSeason } from "@/lib/roster";
import { buildReport } from "@/lib/reports";
import { getDoc } from "@/lib/docs";
import type { Exam } from "@/lib/exam";
import { circleStyle, circleTitle, fullCircle, isMorning, sortCircles } from "@/lib/id/circles";
import { nStudents } from "@/lib/id/words";
import { Go, Row, Section, ShamsaSmall, Sq } from "@/components/id/ui";
import { BoardView } from "@/components/id/board";
import { StudentReportPicker } from "./student-report-picker";

export default async function ReportsPage() {
  const db = await createClient();
  const season = await getSeason(db);
  if (!season)
    return (
      <main className="pad">
        <p className="wcard text-center">لا يوجد موسم حالي.</p>
      </main>
    );
  const [roster, week, exam] = await Promise.all([getRoster(db, season.id), buildReport(db, { scope: "all", kind: "week" }), getDoc<Exam>(db, "exam", "current")]);
  const tested = exam?.over && exam.date >= season.start_date;
  const circles = sortCircles([...new Map(roster.filter((s) => s.circleId && s.circle).map((s) => [s.circleId!, { id: s.circleId!, name: s.circle! }])).values()]);
  return (
    <main className="pad">
      <div className="two">
        <div className="grid gap-[26px]">
          {week && (
            <Section title="المجمع هذا الأسبوع">
              <Link href="/admin/reports/view?scope=all&kind=week" className="shw">
                <BoardView board={week.board} className="off" />
                <span className="text-center font-bold">{week.title}</span>
              </Link>
            </Section>
          )}
          <Section title="المجمع كله">
            <div className="list">
              <Row start={<Sq icon="طباعة" />} title="كشف الموسم" sub="حضور كل طالب وتسميعه، للعرض والطباعة" href="/admin/reports/print" end={<Go />} />
              <Row start={<Sq icon="تقرير" />} title="تقرير الأسبوع" sub="الحضور والتسميع في كل حلقة" href="/admin/reports/view?scope=all&kind=week" end={<Go />} />
              <Row start={<Sq icon="جدول" />} title="تقرير الشهر" sub="مقارنة بالشهر الذي قبله" href="/admin/reports/view?scope=all&kind=month" end={<Go />} />
              {tested && <Row start={<Sq icon="اختبار" />} title="نتائج الاختبار الشهري" sub="متوسط الدرجة في كل حلقة" href="/admin/reports/view?scope=all&kind=exam" end={<Go />} />}
              <Row start={<Sq icon="بحث" />} title="بحث الغياب" sub="من غاب بين تاريخين" href="/admin/absence-search" end={<Go />} />
              <Row start={<Sq icon="سجل" />} title="المواسم السابقة" sub="نتائجها وتقاريرها" href="/admin/seasons" end={<Go />} />
            </div>
          </Section>
        </div>
        <div className="grid gap-[26px]">
          {circles
            .filter((c) => isMorning(c.name))
            .map((c) => (
              <Section key={c.id} title={circleTitle(circleStyle(c.name).short)}>
                <div className="list">
                  {(
                    [
                      ["week", "تقرير الأسبوع"],
                      ["month", "تقرير الشهر"],
                    ] as const
                  ).map(([kind, title]) => (
                    <Row key={kind} start={<ShamsaSmall i={circleStyle(c.name).i} w={42} />} title={title} sub="الحضور، والتسميع من أين إلى أين، والتعويض" href={`/admin/reports/view?scope=circle&id=${c.id}&kind=${kind}`} end={<Go />} />
                  ))}
                </div>
              </Section>
            ))}
          <Section title="تقرير كل حلقة">
            <div className="list">
              {circles.filter((c) => !isMorning(c.name)).map((c) => (
                <Row key={c.id} start={<ShamsaSmall i={circleStyle(c.name).i} w={42} />} title={fullCircle(c.name)} sub={nStudents(roster.filter((s) => s.circleId === c.id).length)} href={`/admin/reports/view?scope=circle&id=${c.id}&kind=week`} end={<Go />} />
              ))}
            </div>
          </Section>
          <Section title="تقرير طالب">
            <StudentReportPicker students={roster.map(({ id, code, name, circleId, circle }) => ({ id, code, name, circleId, circle }))} />
          </Section>
          <p className="note">الأب يفتح تقرير ابنه من بوابته في أي وقت. إرسال التقارير وحدها على واتساب يبدأ بعد ربط رقم المجمع بواتساب الرسمي.</p>
        </div>
      </div>
    </main>
  );
}
