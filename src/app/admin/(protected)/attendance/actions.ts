"use server";

import { revalidatePath } from "next/cache";
import { todayRiyadh } from "@/lib/date";
import { createClient } from "@/lib/supabase/server";
import { sendCloudApiTextMessage } from "@/lib/whatsapp-cloud-api";
import { listDocs, putDocs } from "@/lib/docs";
import { getRoster, getSeason, seasonClosed } from "@/lib/roster";
import { isMorning } from "@/lib/id/circles";
import { cleanPoints } from "@/lib/points";
import { getTeacherCircle, supervisorsOnly } from "@/lib/teacher";
import type { DayEnd } from "@/app/teacher/actions";
import { isTrial } from "@/lib/trial";
import { MAJD } from "@/lib/trial-id";
import { sendToMajd } from "@/lib/whatsapp-trial";
import { notifyAttendanceUpdate } from "@/app/admin/notifications-actions";

export interface AutoPointsSettings {
  isEnabled: boolean;
  pointsPresent: number;
  pointsLate: number;
  pointsExcused: number;
  pointsAbsent: number;
}

export async function getAutoPointsSettingsAction(seasonId: string): Promise<AutoPointsSettings> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("attendance_auto_points_settings")
    .select("is_enabled, points_present, points_late, points_excused, points_absent")
    .eq("season_id", seasonId)
    .maybeSingle();

  return {
    isEnabled: data?.is_enabled ?? false,
    pointsPresent: data?.points_present ?? 0,
    pointsLate: data?.points_late ?? 0,
    pointsExcused: data?.points_excused ?? 0,
    pointsAbsent: data?.points_absent ?? 0,
  };
}

export async function saveAutoPointsSettingsAction(seasonId: string, settings: AutoPointsSettings) {
  const supabase = await createClient();
  const denied = await supervisorsOnly(supabase);
  if (denied) return { error: denied, closed: false };
  const { error } = await supabase.from("attendance_auto_points_settings").upsert(
    {
      season_id: seasonId,
      is_enabled: settings.isEnabled,
      points_present: cleanPoints(settings.pointsPresent),
      points_late: cleanPoints(settings.pointsLate),
      points_excused: cleanPoints(settings.pointsExcused),
      points_absent: cleanPoints(settings.pointsAbsent),
    },
    { onConflict: "season_id" }
  );
  revalidatePath("/admin/attendance");
  return { error: error?.message, closed: false };
}

type AttendanceStatus = "present" | "absent" | "late" | "excused";

// لا نستدعي revalidatePath("/admin/attendance") هنا عمداً: استدعاؤه من Server Function يعيد رسم
// الصفحة كاملة مع كل ضغطة ويستبدل قائمة الطلاب على الجوال أثناء التسجيل السريع (وميض وضياع حالات
// لم تُحفظ بعد)، ويستهلك بيانات الجوال. الواجهة تحدّث نفسها محلياً وعبر Realtime.

export async function setAttendanceAction(studentId: string, programDayId: string, status: AttendanceStatus) {
  const supabase = await createClient();
  const closed = await seasonClosed(supabase);
  if (closed) return { error: closed, closed: true };
  const { error } = await supabase.rpc("mark_attendance", {
    p_student_id: studentId,
    p_program_day_id: programDayId,
    p_status: status,
  });
  revalidatePath("/admin");
  if (!error) notifyAttendanceUpdate(studentId, status).catch((e) => console.error("فشل إشعار الحضور:", e));
  return { error: error?.message, closed: false };
}

/** يمسح حالة الحضور؛ نقاطها التلقائية تُحذف معها (on delete cascade). */
export async function clearAttendanceAction(studentIds: string[], programDayId: string) {
  if (studentIds.length === 0) return { error: undefined };
  const supabase = await createClient();
  const closed = await seasonClosed(supabase);
  if (closed) return { error: closed, closed: true };
  const { error } = await supabase
    .from("attendance_records")
    .delete()
    .eq("program_day_id", programDayId)
    .in("student_id", studentIds);
  revalidatePath("/admin");
  return { error: error?.message, closed: false };
}

/** يسجّل عدة طلاب حاضرين بالتوازي على دفعات (بدل واحد تلو الآخر)، ويُرجع من فشل حفظه. */
export async function bulkMarkPresentAction(studentIds: string[], programDayId: string) {
  const supabase = await createClient();
  if (await seasonClosed(supabase)) return { failed: studentIds };
  const failed: string[] = [];
  const CHUNK = 10;
  for (let i = 0; i < studentIds.length; i += CHUNK) {
    const chunk = studentIds.slice(i, i + CHUNK);
    const results = await Promise.all(
      chunk.map((studentId) =>
        supabase.rpc("mark_attendance", { p_student_id: studentId, p_program_day_id: programDayId, p_status: "present" })
      )
    );
    results.forEach((r, idx) => {
      if (r.error) failed.push(chunk[idx]);
      else notifyAttendanceUpdate(chunk[idx], "present").catch((e) => console.error("فشل إشعار الحضور:", e));
    });
  }
  revalidatePath("/admin");
  return { failed };
}

export interface AttendanceHistoryEntry {
  dayDate: string;
  holiday: boolean;
  status: "present" | "absent" | "late" | "excused" | null;
}

/** أيام الموسم كلها، ما مضى وما يأتي، من الأقدم */
export async function getStudentAttendanceHistoryAction(
  studentId: string,
  seasonId: string
): Promise<AttendanceHistoryEntry[]> {
  const supabase = await createClient();
  const { data: days } = await supabase
    .from("program_days")
    .select("id, day_date, is_holiday")
    .eq("season_id", seasonId)
    .order("day_date");

  const { data: records } = await supabase
    .from("attendance_records")
    .select("program_day_id, status")
    .eq("student_id", studentId)
    .eq("season_id", seasonId);

  const statusByDay = Object.fromEntries((records ?? []).map((r) => [r.program_day_id, r.status]));

  return (days ?? []).map((d) => ({
    dayDate: d.day_date,
    holiday: d.is_holiday,
    status: (statusByDay[d.id] ?? null) as AttendanceHistoryEntry["status"],
  }));
}

export interface BulkWhatsappItem {
  studentId: string;
  phone: string;
  message: string;
  /** للغائب: ما يحتاجه نص الغياب المعتمد */
  absence?: { date: string; circle: string };
}

export interface BulkWhatsappResult {
  fallback: boolean;
  sent: string[];
  failed: { studentId: string; error: string }[];
}

/**
 * يحاول الإرسال الفعلي عبر WhatsApp Cloud API إن كان مفعّلاً ومهيّأً بمفاتيح صالحة.
 * إن كان معطّلاً أو غير مهيّأ، يُرجع fallback=true ليتولى العميل فتح روابط wa.me يدوياً.
 */
export async function bulkSendWhatsappAction(items: BulkWhatsappItem[]): Promise<BulkWhatsappResult> {
  if (isTrial()) {
    // التجربة لا ترسل إلا للطالب الوهمي، مهما كانت القائمة
    const majd = items.find((i) => i.studentId === MAJD);
    if (!majd?.absence) return { fallback: true, sent: [], failed: [] };
    const { data: staff } = await (await createClient()).rpc("is_staff");
    if (!staff) return { fallback: true, sent: [], failed: [] };
    const r = await sendToMajd("absence", { student: "مجد", ...majd.absence });
    return { fallback: false, sent: r.error ? [] : [MAJD], failed: items.filter((i) => i.studentId !== MAJD || r.error).map((i) => ({ studentId: i.studentId, error: i.studentId === MAJD ? r.error! : "تجربة، لا يُرسل إلا لمجد" })) };
  }
  const supabase = await createClient();
  const { data: setting } = await supabase
    .from("app_settings")
    .select("value")
    .eq("category", "whatsapp")
    .eq("key", "cloud_api_enabled")
    .maybeSingle();

  const enabled = Boolean(setting?.value) && Boolean(process.env.WHATSAPP_CLOUD_API_TOKEN);
  if (!enabled) return { fallback: true, sent: [], failed: [] };

  const sent: string[] = [];
  const failed: { studentId: string; error: string }[] = [];

  for (const item of items) {
    const result = await sendCloudApiTextMessage(item.phone, item.message);
    if (result.ok) sent.push(item.studentId);
    else failed.push({ studentId: item.studentId, error: result.error ?? "فشل الإرسال" });
  }

  return { fallback: false, sent, failed };
}

/** إنهاء اليوم من الإدارة: تنتهي كل حلقة اكتمل تحضيرها، ويُحفظ من أُرسلت رسالته حتى لا تتكرر من شاشة المعلم */
export async function endDayForAllAction(dayId: string, sentIds: string[], morning = false): Promise<{ error?: string; ended: number; left: number }> {
  const none = { ended: 0, left: 0 };
  try {
    const db = await createClient();
    const { data: auth } = await db.auth.getUser();
    const { data: staff } = await db.rpc("is_staff");
    if (!auth.user || !staff) return { ...none, error: "غير مصرّح" };
    const [{ data: day }, season, mine, { data: me }] = await Promise.all([
      db.from("program_days").select("id, day_date").eq("id", dayId).maybeSingle(),
      getSeason(db),
      getTeacherCircle(db, auth.user.id),
      db.from("profiles").select("full_name").eq("id", auth.user.id).maybeSingle(),
    ]);
    if (season?.ended) return { ...none, error: "انتهى الموسم" };
    if (!day || !season || day.day_date > todayRiyadh()) return { ...none, error: "اليوم غير صالح" };
    const [everyone, { data: att }, before] = await Promise.all([
      getRoster(db, season.id, mine ?? undefined),
      db.from("attendance_records").select("student_id, program_day_id, status").eq("program_day_id", dayId),
      listDocs<DayEnd>(db, "day_end", { prefix: `${day.day_date}:` }),
    ]);
    const roster = everyone.filter((s) => isMorning(s.circle) === morning);
    const status = new Map((att ?? []).map((a) => [a.student_id, a.status]));
    const circles = [...new Set(roster.flatMap((s) => (s.circleId ? [s.circleId] : [])))];
    const done = circles.filter((c) => roster.every((s) => s.circleId !== c || status.has(s.id)));
    const sent = new Set(sentIds);
    if (done.length)
      await putDocs(
        db,
        "day_end",
        done.map((c) => {
          const key = `${day.day_date}:${c}`;
          const old = before.find((d) => d.key === key)?.value;
          const now = roster.filter((s) => s.circleId === c && sent.has(s.id) && status.get(s.id) === "absent").map((s) => s.id);
          return { key, value: { at: old?.at ?? new Date().toISOString(), by: old?.by ?? me?.full_name ?? "", sent: [...new Set([...(old?.sent ?? []), ...now])] } satisfies DayEnd };
        })
      );
    revalidatePath("/admin");
    return { ended: done.length, left: circles.length - done.length };
  } catch {
    return { ...none, error: "تعذّر إنهاء اليوم، جرّب مرة أخرى" };
  }
}

export interface AttendancePrintCircle {
  circleId: string | null;
  circleName: string;
  count: number;
}

export async function getAttendancePrintCirclesAction(seasonId: string): Promise<AttendancePrintCircle[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("student_season_enrollments")
    .select("circle_id, circles(name)")
    .eq("season_id", seasonId)
    .eq("status", "active");

  const map = new Map<string, AttendancePrintCircle>();
  for (const e of data ?? []) {
    const c = Array.isArray(e.circles) ? e.circles[0] : e.circles;
    const key = e.circle_id ?? "none";
    const cur = map.get(key) ?? { circleId: e.circle_id, circleName: c?.name ?? "بدون حلقة", count: 0 };
    cur.count++;
    map.set(key, cur);
  }
  return Array.from(map.values()).sort((a, b) => a.circleName.localeCompare(b.circleName, "ar"));
}
