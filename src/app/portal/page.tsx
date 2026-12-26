import { cookies, headers } from "next/headers";
import { todayRiyadh } from "@/lib/date";
import { redirect } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { verifyParentToken, PARENT_COOKIE_NAME } from "@/lib/parent-session";
import { getRemoteStudyEnabled } from "@/lib/settings";
import { getDoc, listDocs } from "@/lib/docs";
import type { Leave, StudentExtra, Tasmee } from "@/lib/tasmee";
import { owedText, rangeText, type Heard } from "@/lib/plan";
import { getPlans } from "@/lib/plan-data";

import { totalScore, type Exam, type ExamResult } from "@/lib/exam";
import { rangeEn } from "@/lib/id/english";
import { LANG_COOKIE, langOf } from "@/lib/lang";
import { getLeaders } from "@/lib/leaders";
import { getOpenDays } from "@/lib/days";
import { getProgramInfo } from "@/lib/settings";
import { isTrial } from "@/lib/trial";
import { MAJD } from "@/lib/trial-id";
import { listWaNotes } from "@/lib/whatsapp-inbox";
import { TrialStrip } from "@/components/layout/trial-strip";
import { PortalClient } from "./portal-client";

const rangeE = (x?: Heard) => (x?.f && x.t ? rangeEn(x.f, x.t) : "");
const range = (x?: Heard) => (x?.f && x.t ? rangeText(x.f, x.t) : "");

export default async function ParentPortalPage() {
  const cookieStore = await cookies();
  const session = verifyParentToken(cookieStore.get(PARENT_COOKIE_NAME)?.value);
  if (!session) redirect("/portal/login");

  const admin = createAdminClient();

  const { data: students } = await admin
    .from("students")
    .select("id, code, full_name, guardian_phone, status, photo_url")
    .eq("guardian_phone", session.phone);

  if (!students || students.length === 0) redirect("/portal/login");

  const { data: currentSeason } = await admin.from("seasons").select("id, name, start_date").eq("status", "current").maybeSingle();

  const studentIds = students.map((s) => s.id);

  const todayIso = todayRiyadh();

  const [{ data: enrollments }, { data: attendance }, { data: achievements }, { data: badges }, { data: monthlyResults }, { data: parentNotes }, remoteStudyEnabled, { data: recentDays }, tasmee, extras, owes, leaders, days, info] =
    await Promise.all([
      currentSeason
        ? admin
            .from("student_season_enrollments")
            .select("student_id, total_points, circles(name, color_token, meeting_url, remote_active), groups(name, color_token)")
            .in("student_id", studentIds)
            .eq("season_id", currentSeason.id)
        : Promise.resolve({ data: [] }),
      currentSeason
        ? admin.from("attendance_records").select("student_id, status, program_day_id").in("student_id", studentIds).eq("season_id", currentSeason.id)
        : Promise.resolve({ data: [] }),
      currentSeason
        ? admin
            .from("student_achievements")
            .select("student_id, achievements(name, icon)")
            .in("student_id", studentIds)
            .eq("season_id", currentSeason.id)
        : Promise.resolve({ data: [] }),
      currentSeason
        ? admin
            .from("student_badges")
            .select("student_id, badges(name, icon)")
            .in("student_id", studentIds)
            .eq("season_id", currentSeason.id)
        : Promise.resolve({ data: [] }),
      currentSeason
        ? admin
            .from("monthly_results")
            .select("student_id, period_label, percentage, status_text")
            .in("student_id", studentIds)
            .eq("season_id", currentSeason.id)
            .eq("is_published", true)
        : Promise.resolve({ data: [] }),
      admin
        .from("parent_notes")
        .select("id, student_id, sender, message, created_at")
        .in("student_id", studentIds)
        .order("created_at", { ascending: true }),
      getRemoteStudyEnabled(admin),
      // آخر 14 يوماً دراسياً للمتابعة فقط (لا تدخل في حساب النسبة)
      currentSeason
        ? admin
            .from("program_days")
            .select("id, day_date")
            .eq("season_id", currentSeason.id)
            .eq("is_holiday", false)
            .lte("day_date", todayIso)
            .order("day_date", { ascending: false })
            .limit(5)
        : Promise.resolve({ data: [] }),
      Promise.all(studentIds.map((id) => listDocs<Tasmee>(admin, "tasmee", { suffix: `:${id}` }))),
      Promise.all(studentIds.map((id) => getDoc<StudentExtra>(admin, "student_extra", id))),
      currentSeason ? Promise.all(studentIds.map((id) => getPlans(admin, currentSeason, todayIso, id).then((p) => p.owe(id)))) : Promise.resolve([]),
      getLeaders(admin),
      currentSeason ? getOpenDays(admin, currentSeason.id) : Promise.resolve(null),
      getProgramInfo(admin),
    ]);
  const leaves = days?.next ? await listDocs<Leave>(admin, "leave", { prefix: `${days.next.date}:` }) : [];

  const saved = await getDoc<Exam>(admin, "exam", "current");
  const exam = saved && currentSeason && saved.date < currentSeason.start_date ? null : saved;
  const results = exam?.published ? await Promise.all(studentIds.map((id) => getDoc<ExamResult>(admin, "exam_result", `${exam.date}:${id}`))) : [];

  const live = isTrial() && studentIds.includes(MAJD);
  const waOf = new Map(live ? (await listWaNotes()).map((n) => [n.id, n]) : []);

  const lastDays = [...(recentDays ?? [])].reverse();

  if (parentNotes?.length) {
    await admin
      .from("parent_notes")
      .update({ is_read_by_parent: true })
      .in("student_id", studentIds)
      .eq("sender", "admin")
      .eq("is_read_by_parent", false);
  }

  const studentsData = students.map((s, k) => {
    const enrollment = enrollments?.find((e) => e.student_id === s.id);
    const att = (attendance ?? []).filter((a) => a.student_id === s.id);
    const present = att.filter((a) => a.status === "present").length;
    const late = att.filter((a) => a.status === "late").length;
    const absent = att.filter((a) => a.status === "absent").length;
    const excused = att.filter((a) => a.status === "excused").length;
    // نسبة الحضور على كامل الموسم: التأخر نصف يوم، وأيام العذر لا تُحسب
    const countedDays = present + late + absent;
    const attendanceRate = countedDays > 0 ? Math.round(((present + late / 2) / countedDays) * 100) : null;
    const statusByDay = new Map(att.map((a) => [a.program_day_id, a.status]));
    const circle = Array.isArray(enrollment?.circles) ? enrollment?.circles[0] : enrollment?.circles;
    const group = Array.isArray(enrollment?.groups) ? enrollment?.groups[0] : enrollment?.groups;

    return {
      id: s.id,
      code: s.code,
      fullName: s.full_name,
      circleName: circle?.name ?? null,
      groupName: group?.name ?? null,
      photoUrl: s.photo_url,
      // الرابط لا يُرسل للمتصفح إلا إذا كانت الدراسة عن بعد مفعّلة لهذه الحلقة أو للجميع
      meetingUrl: circle?.meeting_url && (remoteStudyEnabled || circle.remote_active) ? circle.meeting_url : null,
      totalPoints: enrollment?.total_points ?? 0,
      attendance: { present, late, absent, excused },
      attendanceRate,
      rank: leaders.all.findIndex((l) => l.id === s.id) + 1,
      juz: extras[k]?.juz ?? null,
      owe: { h: owes[k]?.h ?? 0, m: owes[k]?.m ?? 0 },
      owed: owedText(owes[k]?.h ?? 0, owes[k]?.m ?? 0),
      examScore: results[k] ? totalScore(results[k]) : null,
      tasmee: tasmee[k].map((d) => ({ date: d.key.slice(0, 10), h: d.value.h, m: d.value.m, by: d.value.by, hr: range(d.value.hx), mr: range(d.value.mx), hrEn: rangeE(d.value.hx), mrEn: rangeE(d.value.mx) })).reverse(),
      onLeave: leaves.some((l) => l.key.endsWith(s.id)),
      recentDays: lastDays.map((d) => ({ date: d.day_date, status: statusByDay.get(d.id) ?? null })),
      achievements: (achievements ?? [])
        .filter((a) => a.student_id === s.id)
        .map((a) => {
          const ach = Array.isArray(a.achievements) ? a.achievements[0] : a.achievements;
          return { name: ach?.name ?? "", icon: ach?.icon ?? null };
        }),
      badges: (badges ?? [])
        .filter((b) => b.student_id === s.id)
        .map((b) => {
          const badge = Array.isArray(b.badges) ? b.badges[0] : b.badges;
          return { name: badge?.name ?? "", icon: badge?.icon ?? null };
        }),
      monthlyResults: (monthlyResults ?? [])
        .filter((m) => m.student_id === s.id)
        .map((m) => ({ periodLabel: m.period_label, percentage: m.percentage, statusText: m.status_text })),
      notes: (parentNotes ?? [])
        .filter((n) => n.student_id === s.id)
        .map((n) => ({ id: n.id, sender: n.sender, message: n.message, createdAt: n.created_at, wa: !!waOf.get(n.id)?.wa, mime: waOf.get(n.id)?.media?.mime })),
    };
  });

  return (
    <div className="id-page flex min-h-dvh flex-col">
      <TrialStrip />
      <PortalClient
        students={studentsData}
        lang={langOf(cookieStore.get(LANG_COOKIE)?.value, (await headers()).get("accept-language"))}
        live={live}
        today={days?.today ?? null}
        next={days?.next ?? null}
        contactPhone={info.contact_phone}
        // المعرّفات الحقيقية لبقية الطلاب لا تُرسل للمتصفح
        leaders={leaders.all.slice(0, 10).map((r, i) => ({ ...r, id: students.some((s) => s.id === r.id) ? r.id : String(i) }))}
        circles={leaders.circles}
      />
    </div>
  );
}
