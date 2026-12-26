"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { seasonClosed } from "@/lib/roster";
import { notifyAchievementUnlocked, notifyBadgeAwarded } from "@/app/admin/notifications-actions";
import { studentSearchFilter } from "@/lib/text";
import { MEDALS } from "@/lib/id/levels";
import { getDoc, putDocs } from "@/lib/docs";
import type { StudentExtra } from "@/lib/tasmee";
import { supervisorsOnly } from "@/lib/teacher";
import { awardPointsAction } from "../points/actions";

export type FormState = { error?: string; success?: boolean } | null;

function parseDuration(formData: FormData): number | null {
  const raw = String(formData.get("display_duration_days") ?? "").trim();
  if (!raw) return null;
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? n : null;
}

export async function upsertAchievementAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const id = String(formData.get("id") ?? "");
  const name = String(formData.get("name") ?? "").trim();
  const description = String(formData.get("description") ?? "").trim();
  const icon = String(formData.get("icon") ?? "").trim();
  const pointsAwarded = Number(formData.get("points_awarded") ?? 0);
  const displayDurationDays = parseDuration(formData);

  if (!name) return { error: "الاسم مطلوب." };

  const supabase = await createClient();
  const payload = {
    name,
    description: description || null,
    icon: icon || null,
    points_awarded: pointsAwarded,
    display_duration_days: displayDurationDays,
  };
  const { error } = id
    ? await supabase.from("achievements").update(payload).eq("id", id)
    : await supabase.from("achievements").insert(payload);

  if (error) return { error: error.message };
  revalidatePath("/admin/achievements");
  return { success: true };
}

export async function upsertBadgeAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const id = String(formData.get("id") ?? "");
  const name = String(formData.get("name") ?? "").trim();
  const description = String(formData.get("description") ?? "").trim();
  const icon = String(formData.get("icon") ?? "").trim();
  const displayDurationDays = parseDuration(formData);

  if (!name) return { error: "الاسم مطلوب." };

  const supabase = await createClient();
  const payload = {
    name,
    description: description || null,
    icon: icon || null,
    color_token: "accent",
    display_duration_days: displayDurationDays,
  };
  const { error } = id
    ? await supabase.from("badges").update(payload).eq("id", id)
    : await supabase.from("badges").insert(payload);

  if (error) return { error: error.message };
  revalidatePath("/admin/achievements");
  return { success: true };
}

export async function upsertFlagAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const id = String(formData.get("id") ?? "");
  const name = String(formData.get("name") ?? "").trim();
  const description = String(formData.get("description") ?? "").trim();
  const severity = String(formData.get("severity") ?? "info") as "info" | "warning" | "critical";
  const requiresAction = formData.get("requires_action") === "on";
  const displayDurationDays = parseDuration(formData);

  if (!name) return { error: "الاسم مطلوب." };

  const supabase = await createClient();
  const payload = {
    name,
    description: description || null,
    severity,
    requires_action: requiresAction,
    display_duration_days: displayDurationDays,
  };
  const { error } = id
    ? await supabase.from("flags").update(payload).eq("id", id)
    : await supabase.from("flags").insert(payload);

  if (error) return { error: error.message };
  revalidatePath("/admin/achievements");
  return { success: true };
}

export async function toggleActiveAction(table: "achievements" | "badges" | "flags", id: string, isActive: boolean) {
  const supabase = await createClient();
  await supabase.from(table).update({ is_active: isActive }).eq("id", id);
  revalidatePath("/admin/achievements");
}

export async function searchStudentsAction(query: string) {
  const supabase = await createClient();
  const filter = studentSearchFilter(query);
  if (!filter) return [];
  const { data } = await supabase
    .from("students")
    .select("id, full_name, code")
    .eq("status", "active")
    .or(filter)
    .limit(10);
  return data ?? [];
}

async function getCurrentSeasonId(supabase: Awaited<ReturnType<typeof createClient>>) {
  const { data } = await supabase.from("seasons").select("id").eq("status", "current").maybeSingle();
  return data?.id ?? null;
}

export async function grantAchievementAction(studentId: string, achievementId: string) {
  const supabase = await createClient();
  const denied = await supervisorsOnly(supabase);
  if (denied) return { error: denied };
  const closed = await seasonClosed(supabase);
  if (closed) return { error: closed };
  const seasonId = await getCurrentSeasonId(supabase);
  if (!seasonId) return { error: "لا يوجد موسم حالي." };

  const { data: achievement } = await supabase
    .from("achievements")
    .select("name, points_awarded")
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

  if (achievement?.name) notifyAchievementUnlocked(studentId, achievement.name).catch((e) => console.error("فشل إشعار الإنجاز:", e));

  revalidatePath(`/admin/students/${studentId}`);
  revalidatePath("/admin/leaderboard");
  return { success: true };
}

export async function grantBadgeAction(studentId: string, badgeId: string) {
  const supabase = await createClient();
  const denied = await supervisorsOnly(supabase);
  if (denied) return { error: denied };
  const seasonId = await getCurrentSeasonId(supabase);
  if (!seasonId) return { error: "لا يوجد موسم حالي." };

  const { error } = await supabase.from("student_badges").insert({ student_id: studentId, season_id: seasonId, badge_id: badgeId });
  if (!error) {
    const { data: badge } = await supabase.from("badges").select("name").eq("id", badgeId).maybeSingle();
    if (badge?.name) notifyBadgeAwarded(studentId, badge.name).catch((e) => console.error("فشل إشعار الوسام:", e));
  }
  revalidatePath(`/admin/students/${studentId}`);
  revalidatePath("/admin/leaderboard");
  return { error: error?.message };
}

export async function grantFlagAction(studentId: string, flagId: string) {
  const supabase = await createClient();
  const seasonId = await getCurrentSeasonId(supabase);

  const { error } = await supabase.from("student_flags").insert({ student_id: studentId, season_id: seasonId, flag_id: flagId });
  revalidatePath(`/admin/students/${studentId}`);
  revalidatePath("/admin");
  return { error: error?.message };
}

/** منح وسام لطالب أو أكثر، مع نقاطه. وسام الهوية الذي لم يُضف بعد يُضاف هنا. */
export async function grantMedalAction(
  medal: { kind: "achievements" | "badges"; id: string | null; name: string; points: number },
  studentIds: string[]
): Promise<{ error?: string }> {
  const supabase = await createClient();
  const denied = await supervisorsOnly(supabase);
  if (denied) return { error: denied };
  const seasonId = await getCurrentSeasonId(supabase);
  if (!seasonId) return { error: "لا يوجد موسم حالي." };
  if (!studentIds.length || studentIds.length > 300) return { error: "اختر طالبًا." };
  // الأوسمة بنقاط، فإن مُنحت بعد الإنهاء غيّرت النتائج
  if (medal.kind === "achievements") {
    const closed = await seasonClosed(supabase);
    if (closed) return { error: closed };
  }

  if (medal.kind === "badges") {
    if (!medal.id) return { error: "الوسام غير موجود." };
    const { error } = await supabase.from("student_badges").insert(studentIds.map((s) => ({ student_id: s, season_id: seasonId, badge_id: medal.id! })));
    if (error) return { error: error.message };
    await Promise.allSettled(studentIds.map((s) => notifyBadgeAwarded(s, medal.name)));
  } else {
    let id = medal.id;
    let points = medal.points;
    if (id) {
      const { data } = await supabase.from("achievements").select("points_awarded").eq("id", id).maybeSingle();
      points = data?.points_awarded ?? 0;
    } else {
      const known = MEDALS.find((m) => m.name === medal.name);
      if (!known) return { error: "الوسام غير موجود." };
      points = known.points;
      const { data: old } = await supabase.from("achievements").select("id").eq("name", known.name).limit(1).maybeSingle();
      if (old) id = old.id;
      else {
        const { data, error } = await supabase.from("achievements").insert({ name: known.name, points_awarded: points }).select("id").single();
        if (error) return { error: error.message };
        id = data.id;
      }
    }
    const { error } = await supabase.from("student_achievements").insert(studentIds.map((s) => ({ student_id: s, season_id: seasonId, achievement_id: id! })));
    if (error) return { error: error.message };
    if (points) {
      const res = await awardPointsAction(studentIds, points, `وسام ${medal.name}`);
      if (res.error) return { error: "مُنح الوسام ولم تُحفظ نقاطه" };
    }
    // وسام الجزء يزيد عدّاد أجزائه، وختم القرآن يكمله
    if (medal.name === "أتمّ جزءًا" || medal.name === "ختم القرآن") {
      const old = await Promise.all(studentIds.map((s) => getDoc<StudentExtra>(supabase, "student_extra", s)));
      await putDocs(supabase, "student_extra", studentIds.map((s, k) => ({ key: s, value: { ...old[k], juz: medal.name === "ختم القرآن" ? 30 : Math.min(30, (old[k]?.juz ?? 0) + 1) } })));
      revalidatePath(`/admin/students/${studentIds[0]}`);
    }
    await Promise.allSettled(studentIds.map((s) => notifyAchievementUnlocked(s, medal.name)));
  }
  revalidatePath("/admin");
  revalidatePath("/admin/leaderboard");
  return {};
}
