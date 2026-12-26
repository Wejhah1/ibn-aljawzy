import { notFound } from "next/navigation";
import { isTrial } from "@/lib/trial";
import { otpOn } from "@/lib/otp";
import { MAJD } from "@/lib/trial-id";
import { listWaNotes, windowEnds } from "@/lib/whatsapp-inbox";
import { createClient } from "@/lib/supabase/server";
import { getCircles, pickCircles } from "@/lib/roster";
import { getDoc } from "@/lib/docs";
import type { StudentExtra } from "@/lib/tasmee";
import { getProgramInfo } from "@/lib/settings";
import { buildWaMeLink, DEFAULT_WHATSAPP_TEMPLATES, fillTemplate } from "@/lib/whatsapp";
import { todayRiyadh } from "@/lib/date";
import { getPlans } from "@/lib/plan-data";
import { StudentProfileClient } from "./student-profile-client";

export default async function StudentProfilePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string }> }) {
  const { id } = await params;
  const toNotes = (await searchParams).tab === "notes";
  const supabase = await createClient();

  const [
    { data: student },
    extra,
    program,
    { data: template },
    { data: enrollments },
    { data: attendanceCounts },
    { data: achievements },
    { data: badges },
    { data: dropoutPeriods },
    circles,
    { data: groups },
    { data: currentSeason },
    { data: parentNotes },
    { data: allAchievements },
    { data: allBadges },
    { data: allFlags },
    { data: studentFlags },
    { data: pointTransactions },
  ] = await Promise.all([
    supabase.from("students").select("*").eq("id", id).maybeSingle(),
    getDoc<StudentExtra>(supabase, "student_extra", id),
    getProgramInfo(supabase),
    supabase.from("whatsapp_templates").select("body").eq("context", "students_list_contact").maybeSingle(),
    supabase
      .from("student_season_enrollments")
      .select("id, season_id, circle_id, group_id, status, total_points, seasons(name, status, start_date), circles(name), groups(name)")
      .eq("student_id", id)
      .order("created_at", { ascending: false }),
    supabase.from("attendance_records").select("season_id, status").eq("student_id", id),
    supabase.from("student_achievements").select("season_id, achievements(name, icon)").eq("student_id", id),
    supabase.from("student_badges").select("season_id, badges(name, icon, color_token)").eq("student_id", id),
    supabase.from("dropout_periods").select("dropped_at, returned_at, reason").eq("student_id", id).order("dropped_at", { ascending: false }),
    getCircles(supabase).then(pickCircles),
    supabase.from("groups").select("id, name").order("name"),
    supabase.from("seasons").select("id, name, start_date").eq("status", "current").maybeSingle(),
    supabase.from("parent_notes").select("id, sender, message, created_at, is_read_by_admin").eq("student_id", id).order("created_at", { ascending: true }),
    supabase.from("achievements").select("id, name, points_awarded").eq("is_active", true).order("name"),
    supabase.from("badges").select("id, name").eq("is_active", true).order("name"),
    supabase.from("flags").select("id, name, severity").eq("is_active", true).order("name"),
    supabase
      .from("student_flags")
      .select("id, flag_id, is_resolved, note, set_at, flags(name, severity)")
      .eq("student_id", id)
      .order("set_at", { ascending: false }),
    supabase
      .from("point_transactions")
      .select("id, points, source, reason, created_at, season_id, profiles(full_name), attendance_records(status)")
      .eq("student_id", id)
      .order("created_at", { ascending: false })
      .limit(100),
  ]);
  if (!student) notFound();
  const mine = enrollments?.find((e) => e.season_id === currentSeason?.id)?.circles;
  const circleName = (Array.isArray(mine) ? mine[0] : mine)?.name ?? "";
  const plans = currentSeason && (await getPlans(supabase, currentSeason, todayRiyadh(), id));

  const attendanceBySeasonStatus: Record<string, Record<string, number>> = {};
  for (const a of attendanceCounts ?? []) {
    attendanceBySeasonStatus[a.season_id] ??= {};
    attendanceBySeasonStatus[a.season_id][a.status] = (attendanceBySeasonStatus[a.season_id][a.status] ?? 0) + 1;
  }

  const wa = isTrial() && id === MAJD ? await listWaNotes() : null;
  const waOf = new Map(wa?.map((n) => [n.id, n]));

  const unread = !!parentNotes?.some((n) => n.sender === "parent" && !n.is_read_by_admin);
  if (unread) {
    await supabase.from("parent_notes").update({ is_read_by_admin: true }).eq("student_id", id).eq("sender", "parent");
  }

  return (
    <StudentProfileClient
      juz={extra?.juz ?? null}
      plan={plans?.plan(id) ?? { h: null, m: null }}
      owe={plans?.owe(id) ?? { h: 0, m: 0 }}
      unread={unread || toNotes}
      whatsapp={buildWaMeLink(student.guardian_phone, fillTemplate(template?.body ?? DEFAULT_WHATSAPP_TEMPLATES.students_list_contact, { name: student.full_name, barcode: student.code, circle: circleName, program: program.program_name, mosque: program.mosque_name }))}
      student={student}
      enrollments={enrollments ?? []}
      attendanceBySeasonStatus={attendanceBySeasonStatus}
      achievements={achievements ?? []}
      badges={badges ?? []}
      dropoutPeriods={dropoutPeriods ?? []}
      circles={circles}
      groups={groups ?? []}
      currentSeason={currentSeason}
      allAchievements={allAchievements ?? []}
      allBadges={allBadges ?? []}
      allFlags={allFlags ?? []}
      studentFlags={studentFlags ?? []}
      parentNotes={(parentNotes ?? []).map((n) => ({ ...n, wa: waOf.get(n.id)?.wa, mime: waOf.get(n.id)?.media?.mime }))}
      waUntil={wa && windowEnds(wa)}
      otp={otpOn()}
      pointTransactions={pointTransactions ?? []}
    />
  );
}
