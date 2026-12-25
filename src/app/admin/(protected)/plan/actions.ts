"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { listDocs, putDoc, putDocs } from "@/lib/docs";
import { getPlans } from "@/lib/plan-data";
import { getSeason } from "@/lib/roster";
import { getTeacherCircle } from "@/lib/teacher";
import { todayRiyadh } from "@/lib/date";
import { changePlan, EMPTY, okPages, type Plan } from "@/lib/plan";

/** المنهج والتعويض تضعهما الإدارة وحدها، لا حساب معلم الحلقة */
async function guard() {
  const db = await createClient();
  const [{ data: auth }, { data: staff }] = await Promise.all([db.auth.getUser(), db.rpc("is_staff")]);
  if (!auth.user || !staff || (await getTeacherCircle(db, auth.user.id))) throw new Error("غير مصرّح");
  return db;
}
const okPlan = (p: Plan) => [p.h, p.m].every((v) => v === null || okPages(v));

export async function savePlansAction(ids: string[], plan: Plan): Promise<{ error?: string }> {
  try {
    if (!ids.length || ids.length > 300 || !ids.every((id) => /^[\w-]{1,64}$/.test(id)) || !okPlan(plan)) return { error: "منهج غير صالح" };
    const db = await guard();
    const old = new Map((await listDocs<Plan>(db, "plan")).map((d) => [d.key, d.value]));
    await putDocs(db, "plan", ids.map((key) => ({ key, value: changePlan(old.get(key) ?? null, plan, todayRiyadh()) })));
    revalidatePath("/admin", "layout");
    return {};
  } catch (e) {
    return { error: (e as Error).message };
  }
}

/** منهج طالب واحد، ومعه رصيد تعويضه كما تراه الإدارة. الفرق يُسجّل تعديلًا بتاريخ اليوم. */
export async function saveStudentPlanAction(id: string, plan: Plan, owe: { h: number; m: number }): Promise<{ error?: string }> {
  try {
    if (!okPlan(plan) || !okPages(owe.h) || !okPages(owe.m)) return { error: "منهج غير صالح" };
    const db = await guard();
    const season = await getSeason(db);
    if (!season) return { error: "لا يوجد موسم حالي" };
    const today = todayRiyadh();
    const book = await getPlans(db, season, today, id);
    const ledger = book.ledger(id) ?? EMPTY;
    const next = changePlan(book.saved(id), plan, today);
    const now = book.owe(id, undefined, next);
    const dh = owe.h - now.h;
    const dm = owe.m - now.m;
    await putDoc(db, "plan", id, next);
    if (dh || dm) {
      const [h, m] = ledger.a?.[today] ?? [0, 0];
      await putDoc(db, "makeup", id, { ...ledger, a: { ...ledger.a, [today]: [h + dh, m + dm] } });
    }
    revalidatePath("/admin", "layout");
    return {};
  } catch (e) {
    return { error: (e as Error).message };
  }
}
