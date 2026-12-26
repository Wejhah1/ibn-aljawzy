"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { isMorning } from "@/lib/id/circles";
import { seasonClosed } from "@/lib/roster";
import { MAJD } from "@/lib/trial-id";
import { replyToMajd } from "@/lib/whatsapp-trial";
import { getDoc, putDoc } from "@/lib/docs";
import type { StudentExtra } from "@/lib/tasmee";
import { deskCode, otpOn } from "@/lib/otp";
import { getTeacherCircle, supervisorsOnly } from "@/lib/teacher";
import { cleanText, composeFullName, toEnglishDigits } from "@/lib/text";
import { normalizePhone } from "@/lib/phone";
import { parseNationalId, type IdType } from "@/lib/student-import";

export type FormState = { error?: string; success?: boolean } | null;

const ID_TYPES: IdType[] = ["national_id", "iqama", "passport", "border_number"];

/** قراءة حقول هوية الطالب من النموذج بعد التنظيف (أرقام إنجليزية، اسم مركّب من أجزائه) */
function readIdentity(formData: FormData) {
  const get = (k: string) => cleanText(formData.get(k));
  const first = get("first_name");
  const father = get("father_name");
  const family = get("family_name");
  // النماذج القديمة كانت ترسل full_name فقط
  const fullName = first || family ? composeFullName(first, father, family) : get("full_name");

  const idRaw = get("national_id");
  const parsedId = parseNationalId(idRaw);
  const chosenType = String(formData.get("id_type") ?? "") as IdType;
  const idType: IdType = ID_TYPES.includes(chosenType) ? chosenType : parsedId.type ?? "iqama";

  return {
    full_name: fullName,
    first_name: first || null,
    father_name: father || null,
    family_name: family || null,
    // نحفظ الرقم منظفاً (بلا مسافات/شرطات، أحرف كبيرة) — وإن كان نصاً غير رقمي نحفظه كما كُتب
    national_id: parsedId.id ?? (idRaw || null),
    id_type: idType,
    nationality: get("nationality") || null,
    personal_number: toEnglishDigits(get("personal_number")) || null,
  };
}

export async function createStudentAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const identity = readIdentity(formData);
  const fullName = identity.full_name;
  const guardianPhone = normalizePhone(String(formData.get("guardian_phone") ?? ""));
  const guardianName = String(formData.get("guardian_name") ?? "").trim();
  const guardianRelation = String(formData.get("guardian_relation") ?? "").trim();
  const birthDate = String(formData.get("birth_date") ?? "");
  const address = String(formData.get("address") ?? "").trim();
  const notes = String(formData.get("notes") ?? "").trim();
  const circleId = String(formData.get("circle_id") ?? "");
  const groupId = String(formData.get("group_id") ?? "");
  const seasonId = String(formData.get("season_id") ?? "");

  const supabase = await createClient();
  // قد لا يكون لأهل طالب الصباحية جوال مسجّل
  const optional = !guardianPhone && circleId ? isMorning((await supabase.from("circles").select("name").eq("id", circleId).maybeSingle()).data?.name) : false;
  if (!fullName || (!guardianPhone && !optional)) return { error: optional ? "اسم الطالب مطلوب." : "اسم الطالب وجوال ولي الأمر مطلوبان." };
  const { data: codeData, error: codeError } = await supabase.rpc("next_student_code");
  if (codeError || !codeData) {
    return { error: "تعذّر توليد كود الطالب: " + (codeError?.message ?? "") };
  }

  const { data: student, error } = await supabase
    .from("students")
    .insert({
      code: codeData,
      ...identity,
      guardian_phone: guardianPhone,
      guardian_name: guardianName || null,
      guardian_relation: guardianRelation || null,
      birth_date: birthDate || null,
      address: address || null,
      notes: notes || null,
    })
    .select("id")
    .single();

  if (error) return { error: "تعذّر إنشاء الطالب: " + error.message };

  if (seasonId) {
    await supabase.from("student_season_enrollments").insert({
      student_id: student.id,
      season_id: seasonId,
      circle_id: circleId || null,
      group_id: groupId || null,
    });
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();
  await supabase.from("audit_log").insert({
    actor_id: user?.id,
    action: "student.create",
    entity_type: "student",
    entity_id: student.id,
    metadata: { full_name: fullName, code: codeData },
  });

  revalidatePath("/admin/students");
  redirect(`/admin/students/${student.id}`);
}

export async function updateStudentAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const id = String(formData.get("id") ?? "");
  const identity = readIdentity(formData);
  const fullName = identity.full_name;
  const guardianPhone = normalizePhone(String(formData.get("guardian_phone") ?? ""));
  const guardianName = String(formData.get("guardian_name") ?? "").trim();
  const guardianRelation = String(formData.get("guardian_relation") ?? "").trim();
  const birthDate = String(formData.get("birth_date") ?? "");
  const address = String(formData.get("address") ?? "").trim();
  const notes = String(formData.get("notes") ?? "").trim();

  const supabase = await createClient();
  const had = guardianPhone ? true : !!(await supabase.from("students").select("guardian_phone").eq("id", id).maybeSingle()).data?.guardian_phone;
  if (!id || !fullName || (!guardianPhone && had)) return { error: "اسم الطالب وجوال ولي الأمر مطلوبان." };
  const { error } = await supabase
    .from("students")
    .update({
      ...identity,
      guardian_phone: guardianPhone,
      guardian_name: guardianName || null,
      guardian_relation: guardianRelation || null,
      birth_date: birthDate || null,
      address: address || null,
      notes: notes || null,
    })
    .eq("id", id);

  if (error) return { error: "تعذّر تحديث بيانات الطالب: " + error.message };

  revalidatePath(`/admin/students/${id}`);
  revalidatePath("/admin/students");
  return { success: true };
}

export async function updateEnrollmentAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const enrollmentId = String(formData.get("enrollment_id") ?? "");
  const studentId = String(formData.get("student_id") ?? "");
  const seasonId = String(formData.get("season_id") ?? "");
  const circleId = String(formData.get("circle_id") ?? "");
  const groupId = String(formData.get("group_id") ?? "");

  const supabase = await createClient();

  if (enrollmentId) {
    const { error } = await supabase
      .from("student_season_enrollments")
      .update({ circle_id: circleId || null, group_id: groupId || null })
      .eq("id", enrollmentId);
    if (error) return { error: "تعذّر تحديث التسجيل: " + error.message };
  } else if (seasonId) {
    const { error } = await supabase.from("student_season_enrollments").insert({
      student_id: studentId,
      season_id: seasonId,
      circle_id: circleId || null,
      group_id: groupId || null,
    });
    if (error) return { error: "تعذّر تسجيل الطالب في الموسم: " + error.message };
  }

  revalidatePath(`/admin/students/${studentId}`);
  return { success: true };
}

export async function dropoutStudentAction(studentId: string, reason: string) {
  const supabase = await createClient();
  const { error } = await supabase.rpc("mark_student_dropped_out", { p_student_id: studentId, p_reason: reason });
  revalidatePath(`/admin/students/${studentId}`);
  revalidatePath("/admin/students");
  return { error: error?.message };
}

/** من عاد في موسم غير الذي انقطع فيه ليس مسجّلًا في الحالي، فنضعه في حلقته بالاسم نفسه */
async function enrollReturned(supabase: Awaited<ReturnType<typeof createClient>>, studentId: string) {
  const [{ data: season }, { data: old }] = await Promise.all([
    supabase.from("seasons").select("id").eq("status", "current").maybeSingle(),
    supabase.from("student_season_enrollments").select("season_id, group_id, circles(name)").eq("student_id", studentId).order("created_at", { ascending: false }),
  ]);
  if (!season || old?.some((e) => e.season_id === season.id)) return;
  const last = old?.[0];
  const name = (Array.isArray(last?.circles) ? last.circles[0] : last?.circles)?.name;
  const { data: circle } = name ? await supabase.from("circles").select("id").eq("season_id", season.id).eq("name", name).limit(1).maybeSingle() : { data: null };
  await supabase.from("student_season_enrollments").insert({ student_id: studentId, season_id: season.id, circle_id: circle?.id ?? null, group_id: last?.group_id ?? null });
}

export async function returnStudentAction(studentId: string) {
  const supabase = await createClient();
  const { error } = await supabase.rpc("mark_student_returned", { p_student_id: studentId });
  if (!error) await enrollReturned(supabase, studentId);
  revalidatePath(`/admin/students/${studentId}`);
  revalidatePath("/admin/students");
  return { error: error?.message };
}

export async function awardAchievementAction(studentId: string, seasonId: string, achievementId: string) {
  const supabase = await createClient();
  const denied = await supervisorsOnly(supabase);
  if (denied) return { error: denied };
  const closed = await seasonClosed(supabase);
  if (closed) return { error: closed };
  const { data: achievement } = await supabase
    .from("achievements")
    .select("points_awarded")
    .eq("id", achievementId)
    .single();

  const { error } = await supabase
    .from("student_achievements")
    .insert({ student_id: studentId, season_id: seasonId, achievement_id: achievementId });
  if (error) return { error: error.message };

  if (achievement?.points_awarded) {
    await supabase.rpc("add_manual_points", {
      p_student_id: studentId,
      p_season_id: seasonId,
      p_points: achievement.points_awarded,
      p_reason: "إنجاز",
    });
  }

  revalidatePath(`/admin/students/${studentId}`);
  return { success: true };
}

export async function awardBadgeAction(studentId: string, seasonId: string, badgeId: string) {
  const supabase = await createClient();
  const denied = await supervisorsOnly(supabase);
  if (denied) return { error: denied };
  const { error } = await supabase.from("student_badges").insert({ student_id: studentId, season_id: seasonId, badge_id: badgeId });
  revalidatePath(`/admin/students/${studentId}`);
  return { error: error?.message };
}

export async function setStudentFlagAction(studentId: string, seasonId: string | null, flagId: string, note?: string) {
  const supabase = await createClient();
  const { error } = await supabase
    .from("student_flags")
    .insert({ student_id: studentId, season_id: seasonId, flag_id: flagId, note: note || null });
  revalidatePath(`/admin/students/${studentId}`);
  revalidatePath("/admin");
  return { error: error?.message };
}

export async function sendParentNoteAdminAction(studentId: string, message: string, via?: "wa" | "portal"): Promise<{ error?: string; late?: boolean }> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (studentId === MAJD) {
    const { data: staff } = await supabase.rpc("is_staff");
    if (!staff) return { error: "غير مصرّح" };
    const r = await replyToMajd(message, user?.id ?? null, via);
    if (r.error) return { error: r.error };
    if (r.sent) {
      revalidatePath(`/admin/students/${studentId}`);
      return { error: undefined };
    }
  }
  const { error } = await supabase
    .from("parent_notes")
    .insert({ student_id: studentId, sender: "admin", sender_profile_id: user?.id, message, is_read_by_admin: true });
  revalidatePath(`/admin/students/${studentId}`);
  // اختير واتساب وانتهت مهلته قبل الإرسال
  return { error: error?.message, late: via === "wa" };
}

export async function deleteParentNoteAdminAction(noteId: string, studentId: string) {
  const supabase = await createClient();
  const { error } = await supabase.from("parent_notes").delete().eq("id", noteId).eq("sender", "admin");
  revalidatePath(`/admin/students/${studentId}`);
  return { error: error?.message };
}

/** رمز دخول تعطيه الإدارة لولي أمر لا يصله واتساب. لا يصدره المعلم. */
export async function parentCodeAction(studentId: string): Promise<{ error?: string; code?: string }> {
  if (!otpOn()) return { error: "غير متاح" };
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "غير مصرّح" };
  const [{ data: staff }, { data: admin }, circle] = await Promise.all([supabase.rpc("is_staff"), supabase.rpc("is_admin"), getTeacherCircle(supabase, user.id)]);
  if (!staff || (!admin && circle)) return { error: "غير مصرّح" };
  const { data: s } = await supabase.from("students").select("guardian_phone").eq("id", studentId).maybeSingle();
  if (!s?.guardian_phone) return { error: "لا يوجد جوال لولي الأمر" };
  try {
    return { code: await deskCode(s.guardian_phone) };
  } catch {
    return { error: "تعذّر إنشاء الرمز، جرّب مرة أخرى" };
  }
}

export async function deleteStudentAction(studentId: string) {
  const supabase = await createClient();
  const { error } = await supabase.rpc("delete_student_permanently", { p_student_id: studentId });
  revalidatePath("/admin/students");
  return { error: error?.message };
}

export async function bulkDropoutAction(studentIds: string[], reason: string) {
  const supabase = await createClient();
  const res = await Promise.all(studentIds.map((id) => supabase.rpc("mark_student_dropped_out", { p_student_id: id, p_reason: reason })));
  revalidatePath("/admin/students");
  const bad = res.filter((r) => r.error).length;
  return { error: bad ? `لم يُسجَّل انقطاع ${bad} من ${studentIds.length}، جرّب مرة أخرى` : undefined };
}

export async function bulkDeleteStudentsAction(studentIds: string[]) {
  const supabase = await createClient();
  const errors: string[] = [];
  for (const id of studentIds) {
    const { error } = await supabase.rpc("delete_student_permanently", { p_student_id: id });
    if (error) errors.push(error.message);
  }
  revalidatePath("/admin/students");
  return { error: errors.length ? `لم يُحذف ${errors.length} من ${studentIds.length}، جرّب مرة أخرى` : undefined };
}

export async function setJuzAction(studentId: string, juz: number): Promise<{ error?: string }> {
  if (!Number.isInteger(juz) || juz < 0 || juz > 30) return { error: "من 0 إلى 30" };
  const supabase = await createClient();
  const { data: staff } = await supabase.rpc("is_staff");
  if (!staff) return { error: "غير مصرّح" };
  try {
    const old = await getDoc<StudentExtra>(supabase, "student_extra", studentId);
    await putDoc(supabase, "student_extra", studentId, { ...old, juz });
  } catch {
    return { error: "لم يُحفظ، جرّب مرة أخرى" };
  }
  return {};
}

export async function resolveStudentFlagAction(studentFlagId: string, studentId: string) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  await supabase
    .from("student_flags")
    .update({ is_resolved: true, resolved_at: new Date().toISOString(), resolved_by: user?.id })
    .eq("id", studentFlagId);
  revalidatePath(`/admin/students/${studentId}`);
  revalidatePath("/admin");
}

export async function bulkTransferStudentsAction(
  studentIds: string[],
  target: "circle" | "group",
  targetId: string
) {
  if (studentIds.length === 0 || !targetId) return { error: "لم يتم تحديد الطلاب أو الوجهة." };

  const supabase = await createClient();
  const { data: currentSeason } = await supabase
    .from("seasons")
    .select("id")
    .eq("status", "current")
    .maybeSingle();
  if (!currentSeason) return { error: "لا يوجد موسم حالي لنقل الطلاب إليه." };

  const patch = target === "circle" ? { circle_id: targetId } : { group_id: targetId };

  const { data: existing, error: fetchError } = await supabase
    .from("student_season_enrollments")
    .select("student_id")
    .eq("season_id", currentSeason.id)
    .in("student_id", studentIds);
  if (fetchError) return { error: "تعذّر قراءة تسجيلات الطلاب: " + fetchError.message };

  const enrolledIds = new Set((existing ?? []).map((e) => e.student_id));

  if (enrolledIds.size > 0) {
    const { error } = await supabase
      .from("student_season_enrollments")
      .update(patch)
      .eq("season_id", currentSeason.id)
      .in("student_id", Array.from(enrolledIds));
    if (error) return { error: "تعذّر نقل الطلاب: " + error.message };
  }

  const missing = studentIds.filter((id) => !enrolledIds.has(id));
  if (missing.length > 0) {
    const { error } = await supabase
      .from("student_season_enrollments")
      .insert(missing.map((id) => ({ student_id: id, season_id: currentSeason.id, ...patch })));
    if (error) return { error: "تعذّر تسجيل بعض الطلاب في الموسم: " + error.message };
  }

  revalidatePath("/admin/students");
  revalidatePath("/admin/circles");
  for (const id of studentIds) revalidatePath(`/admin/students/${id}`);
  return { success: true };
}
