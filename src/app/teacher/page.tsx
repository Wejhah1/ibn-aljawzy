import Link from "next/link";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { getTeacherCircle } from "@/lib/teacher";
import { getCircles, getRoster, getSeason } from "@/lib/roster";
import { getAttendance, getOpenDays } from "@/lib/days";
import { getDoc, listDocs } from "@/lib/docs";
import { isTrial } from "@/lib/trial";
import { DEFAULT_RULES, type PointRules } from "@/lib/points";
import type { Tasmee } from "@/lib/tasmee";
import { startOf } from "@/lib/plan";
import { getPlans } from "@/lib/plan-data";
import { attendanceScore, type Exam, type ExamResult } from "@/lib/exam";
import { circleStyle, fullCircle, sortCircles } from "@/lib/id/circles";
import { bothLanguages } from "@/lib/id/english";
import { getProgramInfo } from "@/lib/settings";
import { DEFAULT_WHATSAPP_TEMPLATES, fillTemplate } from "@/lib/whatsapp";
import { hijriDate, hijriWeekday } from "@/lib/date";
import { Arch, circleVars, Head, Icon, Pattern, Row, Shamsa, ShamsaSmall } from "@/components/id/ui";
import { TrialStrip } from "@/components/layout/trial-strip";
import { Toaster } from "@/components/ui/toaster";
import { logoutAction } from "../admin/login/actions";
import type { DayEnd } from "./actions";
import { TeacherApp } from "./teacher-app";

export const metadata: Metadata = { title: "المعلم" };

const Shell = ({ children }: { children: React.ReactNode }) => (
  <div className="id-page flex min-h-dvh flex-col">
    <TrialStrip />
    {children}
    <Toaster />
  </div>
);

export default async function TeacherPage({ searchParams }: PageProps<"/teacher">) {
  const q = await searchParams;
  const db = await createClient();
  const { data: auth } = await db.auth.getUser();
  if (!auth.user) redirect("/admin/login?as=teacher");
  const [{ data: staff }, mine, season, circles] = await Promise.all([
    db.rpc("is_staff"),
    getTeacherCircle(db, auth.user.id),
    getSeason(db),
    getCircles(db),
  ]);
  const exit = (
    <form action={logoutAction}>
      <button type="submit" className="ib" aria-label="خروج">
        <Icon name="خروج" size={22} />
      </button>
    </form>
  );
  if (!staff || !season)
    return (
      <Shell>
        <Head title="المعلم" round actions={exit} />
        <main className="pad">
          <p className="wcard text-center">{staff ? "لا يوجد موسم حالي. تواصل مع إدارة المجمع." : "حسابك غير مفعّل. تواصل مع إدارة المجمع."}</p>
        </main>
      </Shell>
    );

  const list = sortCircles(circles);
  const circle = list.find((c) => c.id === (mine ?? q.circle));
  if (!circle && mine)
    return (
      <Shell>
        <Head title="المعلم" round actions={exit} />
        <main className="pad">
          <p className="wcard text-center">حسابك غير مربوط بحلقة في هذا الموسم. تواصل مع إدارة المجمع.</p>
        </main>
      </Shell>
    );
  if (!circle)
    return (
      <Shell>
        <Head title="أي حلقة؟" sub="هذه الشاشة كما يراها المعلم" back="/admin" />
        <main className="pad">
          <div className="list mx-auto max-w-[640px]">
            {list.map((c) => (
              <Row key={c.id} href={`/teacher?circle=${c.id}`} start={<ShamsaSmall i={circleStyle(c.name).i} w={42} />} title={fullCircle(c.name)} sub={c.teacher_name ? `المعلم ${c.teacher_name}` : undefined} end={<Icon name="دخول" size={18} />} />
            ))}
          </div>
        </main>
      </Shell>
    );

  const style = circleStyle(circle.name);
  const days = await getOpenDays(db, season.id);
  const asked = days.past.find((d) => d.date === q.day);
  const day = season.ended ? null : (asked ?? days.today);
  const here = (day?: string) => `/teacher?${new URLSearchParams({ ...(mine ? {} : { circle: circle.id }), ...(day ? { day } : {}) })}`;
  if (!day)
    return (
      <Shell>
        <div className="full" style={circleVars(style)}>
          <Pattern i={style.i} />
          <div className="mh">
            <Arch w={200} h={224} color="#F6EFE2" />
            <Shamsa i={style.i} w={112} />
          </div>
          <h1>{season.ended || !days.next ? "انتهى الموسم" : "اليوم إجازة"}</h1>
          <p>{season.ended ? "جزاك الله خيرًا، ونلتقي في الموسم القادم بإذن الله" : days.next ? `نلتقي ${hijriWeekday(days.next.date)} بإذن الله` : "انتهت أيام الموسم، جزاك الله خيرًا"}</p>
          <div className="mt-6 grid w-full max-w-[380px] gap-2.5">
            {days.last && !season.ended && (
              <Link href={here(days.last.date)} className="btn g w">
                افتح {hijriWeekday(days.last.date)}
              </Link>
            )}
            {!mine && (
              <Link href="/admin" className="lnk justify-center text-white!">
                لوحة الإدارة
              </Link>
            )}
          </div>
        </div>
      </Shell>
    );

  const roster = await getRoster(db, season.id, circle.id);
  const ids = roster.map((s) => s.id);
  const [{ data: att }, tasmee, leaves, end, exam, rules, info, { data: tpl }, { data: wa }, plans] = await Promise.all([
    getAttendance(db, days.past, ids).then((data) => ({ data })),
    listDocs<Tasmee>(db, "tasmee", { prefix: `${day.date}:` }),
    listDocs(db, "leave", { prefix: `${day.date}:` }),
    getDoc<DayEnd>(db, "day_end", `${day.date}:${circle.id}`),
    getDoc<Exam>(db, "exam", "current"),
    getDoc<PointRules>(db, "rules", "points"),
    getProgramInfo(db),
    db.from("whatsapp_templates").select("body").eq("context", "attendance_absent").limit(1).maybeSingle(),
    db.from("app_settings").select("value").eq("category", "whatsapp").eq("key", "cloud_api_enabled").maybeSingle(),
    getPlans(db, season, day.date),
  ]);
  const examDay = exam?.date === day.date;
  const results = examDay ? await listDocs<ExamResult>(db, "exam_result", { prefix: `${day.date}:` }) : [];
  const rated = new Map(tasmee.map((t) => [t.key.slice(11), t.value]));
  const tested = new Map(results.map((t) => [t.key.slice(11), t.value]));
  const away = new Set(leaves.map((l) => l.key.slice(11)));
  const students = roster.map((s) => {
    const mineAtt = (att ?? []).filter((a) => a.student_id === s.id);
    const n = (k: string) => mineAtt.filter((a) => a.status === k).length;
    const t = rated.get(s.id);
    return {
      id: s.id,
      name: s.name,
      status: mineAtt.find((a) => a.program_day_id === day.id)?.status ?? null,
      leave: away.has(s.id),
      rate: t ? { h: t.h, m: t.m, hx: t.hx, mx: t.mx } : null,
      plan: { h: t?.hx ? t.hx.n : plans.plan(s.id).h, m: t?.mx ? t.mx.n : plans.plan(s.id).m },
      owe: plans.owe(s.id, day.date),
      start: { h: startOf(plans.ledger(s.id), "h", day.date), m: startOf(plans.ledger(s.id), "m", day.date) },
      exam: tested.get(s.id) ?? null,
      mwz: attendanceScore({ present: n("present"), late: n("late"), absent: n("absent") }),
      message: !s.phone ? "" : bothLanguages(circle.name, "absent", s.name, day.date, fillTemplate(tpl?.body ?? DEFAULT_WHATSAPP_TEMPLATES.attendance_absent, {
        name: s.name,
        program: info.program_name,
        mosque: info.mosque_name,
        date: hijriDate(day.date),
        day: hijriWeekday(day.date).split(" ")[0],
        circle: fullCircle(circle.name),
      })),
    };
  });

  return (
    <Shell>
      <TeacherApp
        key={`${circle.id}${day.id}`}
        circle={{ id: circle.id, name: circle.name, teacher: circle.teacher_name }}
        day={{ id: day.id, date: day.date, label: hijriWeekday(day.date), past: day.date !== days.today?.date }}
        students={students}
        ended={end}
        exam={examDay ? { over: exam!.over } : null}
        rules={{ ...DEFAULT_RULES, ...rules }}
        send={isTrial() ? "trial" : wa?.value === true && process.env.WHATSAPP_CLOUD_API_TOKEN ? "auto" : "manual"}
        back={mine ? null : "/admin"}
        exit={mine ? exit : null}
      />
    </Shell>
  );
}
