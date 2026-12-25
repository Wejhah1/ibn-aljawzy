import { createClient } from "@/lib/supabase/server";
import { getRoster, getSeason } from "@/lib/roster";
import { getOpenDays } from "@/lib/days";
import { getDoc, listDocs } from "@/lib/docs";
import { hifzScore, type Exam, type ExamResult } from "@/lib/exam";
import { hijriWeekday, todayRiyadh } from "@/lib/date";
import { isTrial } from "@/lib/trial";
import { sortCircles } from "@/lib/id/circles";
import { ExamClient } from "./exam-client";

export default async function ExamPage() {
  const db = await createClient();
  const season = await getSeason(db);
  const [saved, days, roster] = await Promise.all([getDoc<Exam>(db, "exam", "current"), season ? getOpenDays(db, season.id) : null, season ? getRoster(db, season.id) : []]);
  // اختبار الموسم السابق في صفحة موسمه
  const exam = saved && season && saved.date < season.start_date ? null : saved;
  const iso = todayRiyadh();
  const docs = exam ? await listDocs<ExamResult>(db, "exam_result", { prefix: `${exam.date}:` }) : [];
  const res = new Map(docs.map((d) => [d.key.slice(11), d.value]));
  const day = exam && days?.all.find((d) => d.date === exam.date);
  const { data: att } = day ? await db.from("attendance_records").select("student_id, program_day_id, status").eq("program_day_id", day.id) : { data: [] };
  const away = new Set((att ?? []).filter((a) => a.status === "absent" || a.status === "excused").map((a) => a.student_id));
  const circles = sortCircles([...new Map(roster.filter((s) => s.circleId && s.circle).map((s) => [s.circleId!, { id: s.circleId!, name: s.circle! }])).values()]);
  return (
    <ExamClient
      key={`${exam?.date}${exam?.over}`}
      exam={exam && { ...exam, label: hijriWeekday(exam.date), started: exam.date <= iso }}
      days={[...(isTrial() ? (days?.all ?? []).filter((d) => d.date < iso).slice(-1) : []), ...(days?.all ?? []).filter((d) => d.date >= iso).slice(0, 15)].map((d) => ({ date: d.date, label: d.date < iso ? `${hijriWeekday(d.date)}، للتجربة الآن` : hijriWeekday(d.date) }))}
      circles={circles.map((c) => {
        const L = roster.filter((s) => s.circleId === c.id);
        return { ...c, total: L.filter((s) => !away.has(s.id) || res.has(s.id)).length, done: L.filter((s) => res.has(s.id)).length };
      })}
      results={roster.flatMap((s) => {
        const r = res.get(s.id);
        return r ? [{ id: s.id, name: s.name, circleId: s.circleId, base: hifzScore(r.q) + r.tajweed + r.behaviour, attendance: r.attendance }] : [];
      })}
    />
  );
}
