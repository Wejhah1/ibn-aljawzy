"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getDoc, putDoc, putDocs } from "@/lib/docs";
import { getSeason } from "@/lib/roster";
import { getTeacherCircle } from "@/lib/teacher";
import { todayRiyadh } from "@/lib/date";
import { EMPTY, okPages, owed, type Ledger, type Plan } from "@/lib/plan";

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
    await putDocs(db, "plan", ids.map((key) => ({ key, value: { h: plan.h, m: plan.m } })));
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
    const ledger = (await getDoc<Ledger>(db, "makeup", id)) ?? EMPTY;
    const dh = owe.h - owed(ledger, "h", season.start_date, today);
    const dm = owe.m - owed(ledger, "m", season.start_date, today);
    await putDoc(db, "plan", id, { h: plan.h, m: plan.m });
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
