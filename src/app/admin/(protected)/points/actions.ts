"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { putDoc } from "@/lib/docs";
import { supervisorsOnly } from "@/lib/teacher";
import { getSeason, seasonClosed } from "@/lib/roster";
import { cleanManual, cleanPoints, DEFAULT_RULES, NOT_MINUS, type ManualPoint, type PointRules } from "@/lib/points";
import { notifyPointsChanged } from "@/app/admin/notifications-actions";

export interface PointsResult {
  error?: string;
  /** معرّفات الحركات المُنشأة (للتراجع) */
  transactionIds: string[];
  /** مجموع نقاط كل طالب بعد العملية، كما في الخادم */
  totals: Record<string, number>;
}

async function readTotals(supabase: Awaited<ReturnType<typeof createClient>>, seasonId: string, studentIds: string[]) {
  const { data } = await supabase
    .from("student_season_enrollments")
    .select("student_id, total_points")
    .eq("season_id", seasonId)
    .in("student_id", studentIds);
  return Object.fromEntries((data ?? []).map((e) => [e.student_id, e.total_points])) as Record<string, number>;
}

function revalidatePoints() {
  // صفحات تعرض المجاميع؛ لا نعيد رسم صفحة رصد النقاط نفسها حتى لا تُستبدل حالتها أثناء الضغط السريع
  revalidatePath("/admin/leaderboard");
  revalidatePath("/admin/students");
  revalidatePath("/admin");
}

/** يمنح (أو يخصم إن كانت القيمة سالبة) نفس عدد النقاط لطالب أو أكثر، في عملية إدراج واحدة. */
export async function awardPointsAction(studentIds: string[], points: number, reason?: string): Promise<PointsResult> {
  const ids = [...new Set(studentIds)];
  if (ids.length === 0) return { transactionIds: [], totals: {} };
  if (!Number.isInteger(points) || points === 0 || Math.abs(points) > 1000) {
    return { error: "عدد النقاط غير صالح", transactionIds: [], totals: {} };
  }

  const supabase = await createClient();
  const [season, { data: auth }, denied] = await Promise.all([getSeason(supabase), supabase.auth.getUser(), supervisorsOnly(supabase)]);
  if (denied) return { error: denied, transactionIds: [], totals: {} };
  if (!season) return { error: "لا يوجد موسم حالي", transactionIds: [], totals: {} };
  if (season.ended) return { error: "انتهى الموسم، فمنح النقاط متوقف", transactionIds: [], totals: {} };

  const cleanReason = reason?.trim() || null;
  const { data, error } = await supabase
    .from("point_transactions")
    .insert(
      ids.map((studentId) => ({
        student_id: studentId,
        season_id: season.id,
        points,
        source: "manual" as const,
        reason: cleanReason,
        created_by: auth.user?.id ?? null,
      }))
    )
    .select("id");
  if (error) return { error: error.message, transactionIds: [], totals: {} };

  for (const id of ids) {
    notifyPointsChanged(id, points, cleanReason ?? undefined).catch((e) => console.error("فشل إشعار النقاط:", e));
  }
  revalidatePoints();
  return { transactionIds: (data ?? []).map((d) => d.id), totals: await readTotals(supabase, season.id, ids) };
}

/** يتراجع عن نقاط يدوية مُنحت للتو (أو يحذف حركة يدوية من سجل الطالب). */
export async function removePointTransactionsAction(transactionIds: string[]): Promise<PointsResult> {
  if (transactionIds.length === 0) return { transactionIds: [], totals: {} };
  const supabase = await createClient();
  const closed = (await supervisorsOnly(supabase)) ?? (await seasonClosed(supabase));
  if (closed) return { error: closed, transactionIds: [], totals: {} };
  const { data, error } = await supabase
    .from("point_transactions")
    .delete()
    .in("id", transactionIds)
    // النقاط التلقائية للحضور ونقاط الإنجازات تُدار من مصدرها، لا تُحذف من هنا
    .eq("source", "manual")
    .select("student_id, season_id");
  if (error) return { error: error.message, transactionIds: [], totals: {} };

  const rows = data ?? [];
  const seasonId = rows[0]?.season_id;
  const studentIds = [...new Set(rows.map((r) => r.student_id))];
  revalidatePoints();
  for (const id of studentIds) revalidatePath(`/admin/students/${id}`);
  return {
    transactionIds: [],
    totals: seasonId ? await readTotals(supabase, seasonId, studentIds) : {},
  };
}

/** قواعد نقاط التسميع التلقائية، وبنود المشرفين اليدوية */
export async function savePointRulesAction(rules: PointRules, manual?: ManualPoint[]) {
  const db = await createClient();
  const denied = await supervisorsOnly(db);
  if (denied) return { error: denied };
  const { on, ...values } = { ...DEFAULT_RULES, ...rules };
  await putDoc(db, "rules", "points", { on: !!on, ...Object.fromEntries((Object.keys(DEFAULT_RULES) as (keyof PointRules)[]).flatMap((k) => (k === "on" ? [] : [[k, NOT_MINUS.includes(k) ? Math.max(0, cleanPoints(values[k])) : cleanPoints(values[k])]]))) });
  if (manual) await putDoc(db, "rules", "manual", { items: cleanManual(manual) });
  revalidatePath("/admin/points");
  return { error: undefined };
}
