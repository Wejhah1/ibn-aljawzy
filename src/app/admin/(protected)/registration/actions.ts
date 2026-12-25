"use server";

import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getDoc, putDoc } from "@/lib/docs";
import { todayRiyadh } from "@/lib/date";
import { isTrial } from "@/lib/trial";
import { CLOSE } from "@/lib/registration-options";
import { getOpenRegistration, type Application, type Registration } from "@/lib/registration";

type Result = { error?: string };
async function staff() {
  const db = await createClient();
  const { data } = await db.rpc("is_staff");
  if (!data) throw new Error("غير مصرّح");
  return db;
}
const run = async (f: () => Promise<Result | void>): Promise<Result> => {
  try {
    const r = await f();
    revalidatePath("/admin/registration");
    revalidatePath("/admin");
    revalidatePath("/");
    return r ?? {};
  } catch (e) {
    return { error: (e as Error).message };
  }
};

/** circleIds: الحلقات التي يختار منها ولي الأمر، أو null ليسجّل بلا حلقة. days = 0 يبقي موعد الإغلاق كما هو. */
export async function openRegistrationAction(circleIds: string[] | null, days: number) {
  return run(async () => {
    const db = await staff();
    // تعديل التسجيل المفتوح يبقي رابطه الذي أُرسل للناس
    const now = await getOpenRegistration(db);
    if (circleIds?.length === 0 || !(CLOSE.some(([, d]) => d === days) || (days === 0 && now))) return { error: "أكمل الاختيارات" };
    const { data: circles } = circleIds ? await db.from("circles").select("id, name").in("id", circleIds) : { data: [] };
    if (circleIds && !circles?.length) return { error: "الحلقة غير موجودة" };
    const until = new Date(`${todayRiyadh()}T12:00:00Z`);
    until.setUTCDate(until.getUTCDate() + days);
    const doc: Registration = {
      token: now?.token ?? randomBytes(6).toString("hex"),
      choose: !!circleIds,
      circles: circles ?? [],
      until: days || !now ? until.toISOString().slice(0, 10) : now.until,
      open: true,
      openedAt: now?.openedAt ?? new Date().toISOString(),
    };
    await putDoc(db, "registration", "current", doc);
  });
}
export async function closeRegistrationAction() {
  return run(async () => {
    const db = await staff();
    const r = await getDoc<Registration>(db, "registration", "current");
    if (r) await putDoc(db, "registration", "current", { ...r, open: false });
  });
}

/** القبول ينشئ الطالب ويسجّله في الموسم الحالي في الحلقة المختارة */
export async function acceptApplicationAction(key: string, circleId: string) {
  return run(async () => {
    const db = await staff();
    const a = await getDoc<Application>(db, "application", key);
    if (!a || a.status !== "new") return { error: "رُدّ على هذا الطلب من قبل" };
    const [{ data: season }, { data: circle }] = await Promise.all([
      db.from("seasons").select("id").eq("status", "current").maybeSingle(),
      db.from("circles").select("id, name").eq("id", circleId).maybeSingle(),
    ]);
    if (!season || !circle) return { error: "اختر الحلقة" };
    let studentId: string | undefined;
    if (!isTrial()) {
      const { data: code, error: noCode } = await db.rpc("next_student_code");
      if (noCode || !code) return { error: "تعذّر توليد رقم الطالب" };
      const { data: s, error } = await db
        .from("students")
        .insert({ code, full_name: a.name, guardian_phone: a.phone, notes: `سجّل بالرابط، عمره ${a.age}، يحفظ: ${a.memorized}` })
        .select("id")
        .single();
      if (error) return { error: "تعذّر إنشاء الطالب" };
      studentId = s.id;
      const { error: enrolled } = await db.from("student_season_enrollments").insert({ student_id: s.id, season_id: season.id, circle_id: circle.id });
      if (enrolled) return { error: "أُنشئ الطالب ولم يُسجَّل في الحلقة، أكمله من صفحة الطلاب" };
    }
    await putDoc(db, "application", key, { ...a, status: "accepted", circle: circle.name, studentId } satisfies Application);
    revalidatePath("/admin/students");
  });
}
export async function declineApplicationAction(key: string) {
  return run(async () => {
    const db = await staff();
    const a = await getDoc<Application>(db, "application", key);
    if (!a || a.status !== "new") return { error: "رُدّ على هذا الطلب من قبل" };
    await putDoc(db, "application", key, { ...a, status: "declined" });
  });
}
