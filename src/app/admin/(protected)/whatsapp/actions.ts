"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getSeason } from "@/lib/roster";
import { getStudyDays } from "@/lib/days";
import { buildReport, type ReportKind, type ReportScope } from "@/lib/reports";
import { getDoc, listDocs, putDoc, putDocs } from "@/lib/docs";
import { normalizePhone } from "@/lib/phone";
import { hijriFull, todayRiyadh } from "@/lib/date";
import { fullCircle } from "@/lib/id/circles";
import { totalScore, type Exam, type ExamResult } from "@/lib/exam";
import { isTrial } from "@/lib/trial";
import { MAJD } from "@/lib/trial-id";
import type { Tasmee } from "@/lib/tasmee";
import { saveSmsKey } from "@/lib/sms";
import { saveWa, sendToMajd, type SendResult } from "@/lib/whatsapp-trial";

async function guard(who: "is_staff" | "is_admin") {
  if (!isTrial()) throw new Error("متاح في نسخة التجربة فقط");
  const db = await createClient();
  const [{ data: auth }, { data: ok }] = await Promise.all([db.auth.getUser(), db.rpc(who)]);
  if (!auth.user || !ok) throw new Error("غير مصرّح");
  return db;
}
const fail = (e: unknown) => ({ error: e instanceof Error ? e.message : "تعذّر الحفظ" });

/** حضور وتسميع سابقان لمجد، حتى لا يكون تقريره فارغًا. تُحفظ في مخزن التجربة وحده. */
async function fillMajd(db: Awaited<ReturnType<typeof guard>>) {
  const season = await getSeason(db);
  if (!season) return;
  if ((await listDocs<Tasmee>(db, "tasmee", { suffix: `:${MAJD}` })).length) return;
  const days = (await getStudyDays(db, season.id)).filter((d) => d.date < todayRiyadh()).slice(-22);
  const at = new Date().toISOString();
  const status = (i: number) => (i % 9 === 4 ? "absent" : i % 7 === 3 ? "late" : "present") as "absent" | "late" | "present";
  await Promise.all(days.map((d, i) => db.rpc("mark_attendance", { p_student_id: MAJD, p_program_day_id: d.id, p_status: status(i) })));
  await putDocs(
    db,
    "tasmee",
    days.flatMap((d, i) => (status(i) === "absent" ? [] : [{ key: `${d.date}:${MAJD}`, value: { h: [0, 0, 1, 0, 2][i % 5], m: [1, 0, 0, 2, 0][i % 5], by: "تجربة", at } satisfies Tasmee }]))
  );
  await putDoc(db, "student_extra", MAJD, { juz: 3 });
}

export async function saveWaAction(phone: string, token: string): Promise<{ error?: string }> {
  try {
    const db = await guard("is_admin");
    const p = normalizePhone(phone);
    if (!/^05\d{8}$/.test(p)) return { error: "اكتب جوالًا سعوديًا مثل 05xxxxxxxx" };
    const t = token.trim();
    if (t && !/^[A-Za-z0-9_-]{40,}$/.test(t)) return { error: "الرمز ناقص أو فيه مسافات، انسخه كاملًا" };
    await saveWa(p, t);
    await fillMajd(db);
    revalidatePath("/", "layout");
    return {};
  } catch (e) {
    return fail(e);
  }
}

export async function saveSmsAction(key: string): Promise<{ error?: string }> {
  try {
    await guard("is_admin");
    const k = String(key ?? "").trim();
    if (!/^[\x21-\x7e]{20,300}$/.test(k)) return { error: "المفتاح ناقص أو فيه مسافات، انسخه كاملًا" };
    await saveSmsKey(k);
    revalidatePath("/admin/whatsapp");
    return {};
  } catch (e) {
    return fail(e);
  }
}

/** تقرير مجد، أو التقرير العام للمجمع، صورةً رسمها المتصفح */
export async function sendReportAction(form: FormData): Promise<SendResult> {
  try {
    const db = await guard("is_staff");
    const kind = form.get("kind") as ReportKind;
    const scope = form.get("scope") as ReportScope;
    const at = String(form.get("at") ?? "") || undefined;
    const image = form.get("image");
    if (!["week", "month", "exam"].includes(kind) || !["student", "all"].includes(scope)) return { error: "تقرير غير معروف" };
    if (!(image instanceof Blob) || image.type !== "image/png" || image.size > 4_000_000) return { error: "صورة التقرير غير صالحة" };
    const report = await buildReport(db, { scope, kind, at, id: scope === "student" ? MAJD : undefined });
    if (!report) return { error: "لا يوجد تقرير لهذه الفترة" };
    const label = report.title.split("، ").slice(1).join("، ");
    if (scope === "all") return await sendToMajd("admin_report", { period: label || report.title }, image);
    if (kind === "week") return await sendToMajd("weekly_report", { student: "مجد", period: label }, image);
    const month = label.replace(/^شهر\s+/, "");
    if (kind === "month") return await sendToMajd("monthly_report", { student: "مجد", month }, image);
    const date = at ?? (await getDoc<Exam>(db, "exam", "current"))?.date;
    const r = date ? await getDoc<ExamResult>(db, "exam_result", `${date}:${MAJD}`) : null;
    if (!r) return { error: "لم تُسجّل درجة مجد بعد" };
    return await sendToMajd("test_result", { student: "مجد", month, score: String(totalScore(r)) }, image);
  } catch (e) {
    return fail(e);
  }
}

/** الرسالتان النصيتان: غياب اليوم، وقبول التسجيل */
export async function sendTextAction(name: "absence" | "registration_accepted"): Promise<SendResult> {
  try {
    const db = await guard("is_staff");
    const season = await getSeason(db);
    if (!season) return { error: "لا يوجد موسم حالي" };
    const [{ data: e }, days] = await Promise.all([
      db.from("student_season_enrollments").select("circles(name)").eq("season_id", season.id).eq("student_id", MAJD).maybeSingle(),
      getStudyDays(db, season.id),
    ]);
    const c = Array.isArray(e?.circles) ? e.circles[0] : e?.circles;
    const circle = `حلقة ${fullCircle(c?.name)}`;
    const today = todayRiyadh();
    const day = name === "absence" ? today : (days.find((d) => d.date > today)?.date ?? today);
    const date = hijriFull(day);
    return await sendToMajd(name, { student: "مجد", circle, date });
  } catch (e) {
    return fail(e);
  }
}
