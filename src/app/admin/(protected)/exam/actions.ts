"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { deleteDoc, getDoc, putDoc } from "@/lib/docs";
import { todayRiyadh } from "@/lib/date";
import { isTrial } from "@/lib/trial";
import type { Exam, ExamResult } from "@/lib/exam";

async function staff() {
  const db = await createClient();
  const { data } = await db.rpc("is_staff");
  if (!data) throw new Error("غير مصرّح");
  return db;
}
const done = () => {
  revalidatePath("/admin/exam");
  revalidatePath("/admin");
  return {};
};
type Result = { error?: string };
const run = async (f: () => Promise<Result | void>): Promise<Result> => {
  try {
    return (await f()) ?? done();
  } catch (e) {
    return { error: (e as Error).message };
  }
};

export async function setExamAction(date: string) {
  return run(async () => {
    const db = await staff();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || (date < todayRiyadh() && !isTrial())) return { error: "اختر يومًا قادمًا" };
    const { data: day } = await db.from("program_days").select("id").eq("day_date", date).eq("is_holiday", false).limit(1).maybeSingle();
    if (!day) return { error: "هذا اليوم ليس يوم دراسة" };
    await putDoc(db, "exam", "current", { date, over: false } satisfies Exam);
  });
}
export async function cancelExamAction() {
  return run(async () => {
    const db = await staff();
    const e = await getDoc<Exam>(db, "exam", "current");
    if (e?.over) return { error: "انتهى الاختبار" };
    await deleteDoc(db, "exam", "current");
  });
}
const change = (p: Partial<Exam>) =>
  run(async () => {
    const db = await staff();
    const e = await getDoc<Exam>(db, "exam", "current");
    if (!e) return { error: "لا يوجد اختبار" };
    const next = { ...e, ...p };
    await putDoc(db, "exam", "current", next);
    // نسخة باسم تاريخها، حتى تبقى النتائج بعد بدء اختبار جديد
    if (next.over) await putDoc(db, "exam", next.date, next);
  });
export async function endExamAction() {
  return change({ over: true });
}
export async function reopenExamAction() {
  return change({ over: false, published: false });
}
export async function publishExamAction() {
  return change({ over: true, published: true });
}

export async function setExamAttendanceAction(date: string, studentId: string, value: number) {
  return run(async () => {
    const db = await staff();
    if (!Number.isInteger(value) || value < 0 || value > 15) return { error: "الدرجة من 0 إلى 15" };
    const key = `${date}:${studentId}`;
    const r = await getDoc<ExamResult>(db, "exam_result", key);
    if (!r) return { error: "لم يُختبر" };
    await putDoc(db, "exam_result", key, { ...r, attendance: value });
  });
}
