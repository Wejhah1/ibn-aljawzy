"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getDoc, listDocs, putDocs } from "@/lib/docs";
import { getTeacherCircle } from "@/lib/teacher";
import { isTrial } from "@/lib/trial";
import { todayRiyadh } from "@/lib/date";
import type { Exam } from "@/lib/exam";

export type SeasonActionState = { error?: string; success?: boolean } | null;

export async function createSeasonAction(
  _prev: SeasonActionState,
  formData: FormData
): Promise<SeasonActionState> {
  const name = String(formData.get("name") ?? "").trim();
  const startDate = String(formData.get("start_date") ?? "");
  const endDate = String(formData.get("end_date") ?? "");
  const weeklyOffDays = formData.getAll("weekly_off_days").map((v) => Number(v));
  const carryOverPoints = formData.get("carry_over_points") === "on";
  const setAsCurrent = formData.get("set_as_current") === "on";
  const carryCircles = formData.get("carry_circles") === "on";
  const carryGroups = formData.get("carry_groups") === "on";

  if (!name || !startDate || !endDate) {
    return { error: "الرجاء تعبئة اسم الموسم وفترته." };
  }
  if (new Date(endDate) <= new Date(startDate)) {
    return { error: "تاريخ النهاية يجب أن يكون بعد تاريخ البداية." };
  }

  const supabase = await createClient();
  const { data: newSeasonId, error } = await supabase.rpc("create_season", {
    p_name: name,
    p_start_date: startDate,
    p_end_date: endDate,
    p_weekly_off_days: weeklyOffDays,
    p_carry_over_points: carryOverPoints,
    p_set_as_current: setAsCurrent,
  });

  if (error) {
    return { error: "تعذّر إنشاء الموسم: " + error.message };
  }

  if (newSeasonId) {
    const carryError = await carryStructureToSeason(supabase, newSeasonId, carryCircles, carryGroups);
    if (carryError) return { error: "أُنشئ الموسم لكن تعذّر ترحيل الحلقات/المجموعات: " + carryError };
    if (carryOverPoints) {
      const pointsError = await recordCarriedPoints(supabase, newSeasonId, startDate);
      if (pointsError) return { error: "أُنشئ الموسم لكن تعذّر تثبيت النقاط المرحّلة: " + pointsError };
    }
    if (setAsCurrent) await relinkTeachers(supabase, newSeasonId).catch((e) => console.error("ربط المعلمين بحلقات الموسم:", e));
  }

  revalidatePath("/admin/seasons");
  revalidatePath("/admin/circles");
  revalidatePath("/admin/students");
  revalidatePath("/admin");
  return { success: true };
}

/**
 * create_season ينسخ حلقة/مجموعة الطالب من الموسم السابق كما هي (تشير لحلقات الموسم القديم).
 * هنا: إن طُلب ترحيل الحلقات ننشئ نسخاً جديدة لها في الموسم الجديد ونربط الطلاب بها.
 * المجموعات عامة (مستقلة عن الحلقات ولا تخص موسماً) فترحيلها يعني إبقاء مجموعة الطالب كما هي.
 * وإن لم يُطلب أيٌّ منهما نفك الارتباط.
 */
async function carryStructureToSeason(
  supabase: Awaited<ReturnType<typeof createClient>>,
  seasonId: string,
  carryCircles: boolean,
  carryGroups: boolean
): Promise<string | null> {
  const { data: enrollments, error: enrollError } = await supabase
    .from("student_season_enrollments")
    .select("id, circle_id, group_id")
    .eq("season_id", seasonId);
  if (enrollError) return enrollError.message;
  if (!enrollments?.length) return null;

  const circleMap = new Map<string, string>();

  if (carryCircles) {
    const oldIds = [...new Set(enrollments.map((e) => e.circle_id).filter((x): x is string => !!x))];
    if (oldIds.length) {
      const { data: oldCircles, error } = await supabase.from("circles").select("*").in("id", oldIds);
      if (error) return error.message;
      for (const c of oldCircles ?? []) {
        const { data: created, error: insErr } = await supabase
          .from("circles")
          .insert({
            name: c.name,
            color_token: c.color_token,
            leader_name: c.leader_name,
            leader_phone: c.leader_phone,
            teacher_name: c.teacher_name,
            teacher_phone: c.teacher_phone,
            is_active: c.is_active,
            season_id: seasonId,
          })
          .select("id")
          .single();
        if (insErr || !created) return insErr?.message ?? "insert circle failed";
        circleMap.set(c.id, created.id);
      }
    }
  }

  for (const e of enrollments) {
    const newCircle = e.circle_id ? circleMap.get(e.circle_id) ?? null : null;
    // المجموعات عامة وغير مرتبطة بالحلقات: تبقى كما هي إن طُلب ترحيلها
    const newGroup = carryGroups ? e.group_id : null;
    const { error } = await supabase
      .from("student_season_enrollments")
      .update({ circle_id: newCircle, group_id: newGroup })
      .eq("id", e.id);
    if (error) return error.message;
  }
  return null;
}

/**
 * create_season يكتب المجموع المرحّل رقمًا فقط، وقاعدة البيانات تعيد حساب المجموع من الحركات عند
 * أول نقطة جديدة، فيضيع. نسجّله حركةً حتى يبقى، بتاريخ قبل الموسم فلا يُحسب في صدارة الأسبوع ولا تقاريره.
 */
async function recordCarriedPoints(supabase: Awaited<ReturnType<typeof createClient>>, seasonId: string, startDate: string): Promise<string | null> {
  const [{ data, error }, { data: auth }] = await Promise.all([
    supabase.from("student_season_enrollments").select("student_id, total_points").eq("season_id", seasonId).neq("total_points", 0),
    supabase.auth.getUser(),
  ]);
  if (error) return error.message;
  if (!data?.length) return null;
  const before = new Date(`${startDate}T12:00:00Z`);
  before.setUTCDate(before.getUTCDate() - 1);
  const { error: failed } = await supabase.from("point_transactions").insert(
    data.map((e) => ({
      student_id: e.student_id,
      season_id: seasonId,
      points: e.total_points,
      source: "manual" as const,
      reason: "رصيد من الموسم السابق",
      created_by: auth.user?.id ?? null,
      created_at: before.toISOString(),
    }))
  );
  return failed?.message ?? null;
}

/** حلقات كل موسم نسخ جديدة، فننقل حساب كل معلم إلى حلقته بالاسم نفسه في الموسم الذي صار حاليًا */
async function relinkTeachers(supabase: Awaited<ReturnType<typeof createClient>>, seasonId: string) {
  const [links, { data: circles }] = await Promise.all([listDocs<{ circleId: string }>(supabase, "teacher"), supabase.from("circles").select("id, name, season_id")]);
  const moved = links.flatMap((l) => {
    const now = circles?.find((c) => c.id === l.value.circleId);
    const next = now && now.season_id !== seasonId ? circles?.find((c) => c.season_id === seasonId && c.name === now.name) : null;
    return next ? [{ key: l.key, value: { ...l.value, circleId: next.id } }] : [];
  });
  await putDocs(supabase, "teacher", moved);
}

const chunks = <T,>(list: T[], size = 100) => Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, (i + 1) * size));

/**
 * يعدّل اسم الموسم وفترته وإجازته الأسبوعية، ويضبط أيام البرنامج عليها.
 * لا يحذف أبدًا يومًا فيه حضور (حذف اليوم يحذف حضوره)، وتغيير الإجازة الأسبوعية لا يمس الأيام الماضية.
 */
export async function updateSeasonAction(
  seasonId: string,
  v: { name: string; start: string; end: string; off: number[] }
): Promise<{ error?: string; added: number; removed: number; trial: boolean }> {
  const fail = (error: string) => ({ error, added: 0, removed: 0, trial: isTrial() });
  const name = v.name.trim();
  const off = [...new Set(v.off)].filter((d) => Number.isInteger(d) && d >= 0 && d <= 6).sort();
  const isDate = (d: string) => /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(d));
  if (!name || !isDate(v.start) || !isDate(v.end)) return fail("اكتب اسم الموسم وفترته.");
  if (v.end <= v.start) return fail("آخر يوم يجب أن يكون بعد أول يوم.");
  if (Date.parse(v.end) - Date.parse(v.start) > 400 * 86_400_000) return fail("الفترة أطول من سنة، راجع التاريخين.");
  if (off.length === 7) return fail("اترك يومًا واحدًا على الأقل للدراسة.");

  try {
    const db = await createClient();
    const { data: auth } = await db.auth.getUser();
    if (!auth.user) return fail("سجّل الدخول من جديد.");
    const [{ data: me }, teacher] = await Promise.all([db.from("profiles").select("role, is_active").eq("id", auth.user.id).maybeSingle(), getTeacherCircle(db, auth.user.id)]);
    if (!me?.is_active || (me.role !== "admin" && teacher)) return fail("تعديل الموسم للإدارة فقط.");

    const [{ data: old }, { data: days, error: noDays }, exam] = await Promise.all([
      db.from("seasons").select("start_date, end_date").eq("id", seasonId).maybeSingle(),
      db.from("program_days").select("id, day_date").eq("season_id", seasonId),
      getDoc<Exam>(db, "exam", "current"),
    ]);
    if (!old || noDays || !days) return fail("تعذّر قراءة الموسم.");

    const today = todayRiyadh();
    const have = new Set(days.map((d) => d.day_date));
    const dow = (d: string) => new Date(`${d}T12:00:00Z`).getUTCDay();
    const outside = (d: string) => d < v.start || d > v.end;
    const drop = days.filter((d) => outside(d.day_date) || (d.day_date > today && off.includes(dow(d.day_date))));
    const add: string[] = [];
    for (const c = new Date(`${v.start}T12:00:00Z`); ; c.setUTCDate(c.getUTCDate() + 1)) {
      const d = c.toISOString().slice(0, 10);
      if (d > v.end) break;
      if (!have.has(d) && !off.includes(dow(d)) && (d >= today || d < old.start_date || d > old.end_date)) add.push(d);
    }

    if (exam && !exam.over && drop.some((d) => d.day_date === exam.date)) return fail("في الأيام التي ستُحذف يوم اختبار محدد. غيّر موعد الاختبار أولًا.");
    const counts = await Promise.all(chunks(drop.map((d) => d.id)).map((ids) => db.from("attendance_records").select("id", { count: "exact", head: true }).in("program_day_id", ids)));
    if (counts.some((c) => c.error || c.count === null)) return fail("تعذّر التأكد من الحضور المسجّل، فلم يتغيّر شيء.");
    if (counts.some((c) => c.count)) return fail("بعض الأيام التي ستُحذف فيها حضور مسجّل، فلم يتغيّر شيء. اختر فترة تشملها.");

    const { data: saved, error } = await db.from("seasons").update({ name, start_date: v.start, end_date: v.end, weekly_off_days: off }).eq("id", seasonId).select("id");
    if (error || !saved?.length) return fail("تعذّر حفظ الموسم.");
    if (add.length) {
      const { error: e } = await db.from("program_days").upsert(add.map((day_date) => ({ season_id: seasonId, day_date })), { onConflict: "season_id,day_date", ignoreDuplicates: true });
      if (e) return fail("حُفظ الموسم ولم تُضف أيامه الجديدة. اضغط حفظ مرة أخرى.");
    }
    for (const ids of chunks(drop.map((d) => d.id))) {
      const { error: e } = await db.from("program_days").delete().in("id", ids);
      if (e) return fail("حُفظ الموسم ولم تُحذف الأيام الزائدة. اضغط حفظ مرة أخرى.");
    }
    revalidatePath("/", "layout");
    return { added: add.length, removed: drop.length, trial: isTrial() };
  } catch {
    return fail("تعذّر حفظ الموسم، حاول مرة أخرى.");
  }
}

export async function setCurrentSeasonAction(seasonId: string) {
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_current_season", { p_season_id: seasonId });
  if (!error) await relinkTeachers(supabase, seasonId).catch((e) => console.error("ربط المعلمين بحلقات الموسم:", e));
  revalidatePath("/admin/seasons");
  revalidatePath("/admin");
  return { error: error?.message };
}

export async function archiveSeasonAction(seasonId: string) {
  const supabase = await createClient();
  const { error } = await supabase.rpc("archive_season", { p_season_id: seasonId });
  revalidatePath("/admin/seasons");
  revalidatePath("/admin");
  return { error: error?.message };
}

export interface ProgramDay {
  id: string;
  day_date: string;
  is_holiday: boolean;
  note: string | null;
}

export async function getProgramDaysAction(seasonId: string): Promise<ProgramDay[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("program_days")
    .select("id, day_date, is_holiday, note")
    .eq("season_id", seasonId)
    .order("day_date");
  return data ?? [];
}

export async function toggleHolidayAction(dayId: string, isHoliday: boolean, note?: string) {
  const supabase = await createClient();
  const { error } = await supabase
    .from("program_days")
    .update({ is_holiday: isHoliday, note: isHoliday ? note || null : null })
    .eq("id", dayId);
  revalidatePath("/admin/seasons");
  revalidatePath("/admin/attendance");
  revalidatePath("/admin/reports");
  return { error: error?.message };
}

export async function markHolidayRangeAction(
  seasonId: string,
  startDate: string,
  endDate: string,
  note: string
): Promise<{ error?: string; count?: number }> {
  if (!startDate || !endDate || endDate < startDate) return { error: "فترة غير صالحة." };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("program_days")
    .update({ is_holiday: true, note: note || null })
    .eq("season_id", seasonId)
    .gte("day_date", startDate)
    .lte("day_date", endDate)
    .select("id");

  if (error) return { error: error.message };

  revalidatePath("/admin/seasons");
  revalidatePath("/admin/attendance");
  revalidatePath("/admin/reports");
  return { count: data?.length ?? 0 };
}

export async function deleteSeasonPermanentlyAction(seasonId: string) {
  const supabase = await createClient();
  const { error } = await supabase.rpc("delete_season_permanently", { p_season_id: seasonId });
  revalidatePath("/admin/seasons");
  revalidatePath("/admin");
  return { error: error?.message };
}
