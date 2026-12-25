"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { deleteDoc, getDoc, listDocs, putDoc } from "@/lib/docs";
import { getSeason } from "@/lib/roster";
import { getTeacherCircle } from "@/lib/teacher";
import { isTrial } from "@/lib/trial";
import { DEFAULT_RULES, tasmeePoints, type PointRules } from "@/lib/points";
import { DEFAULT_WHATSAPP_TEMPLATES, buildWaMeLink, fillTemplate } from "@/lib/whatsapp";
import { getProgramInfo } from "@/lib/settings";
import { fullCircle } from "@/lib/id/circles";
import { hijriDate, hijriFull, hijriWeekday, todayRiyadh } from "@/lib/date";
import { sendToMajd } from "@/lib/whatsapp-trial";
import { MAJD } from "@/lib/trial-id";
import { bulkSendWhatsappAction } from "../admin/(protected)/attendance/actions";
import type { Tasmee } from "@/lib/tasmee";
import type { Exam, ExamResult } from "@/lib/exam";

/** يتأكد أن الداخل من فريق المجمع، وأن الطالب من حلقة المعلم إن كان حسابه مربوطًا بحلقة */
async function guard(studentId?: string, circleId?: string) {
  const db = await createClient();
  const { data: auth } = await db.auth.getUser();
  const { data: staff } = await db.rpc("is_staff");
  if (!auth.user || !staff) throw new Error("غير مصرّح");
  const season = await getSeason(db);
  if (!season) throw new Error("لا يوجد موسم حالي");
  if (season.ended) throw new Error("انتهى الموسم");
  const mine = await getTeacherCircle(db, auth.user.id);
  if (mine && circleId && mine !== circleId) throw new Error("غير مصرّح");
  if (studentId) {
    const { data: e } = await db.from("student_season_enrollments").select("circle_id").eq("season_id", season.id).eq("student_id", studentId).maybeSingle();
    if (!e || (mine && e.circle_id !== mine)) throw new Error("غير مصرّح");
  }
  const { data: me } = await db.from("profiles").select("full_name").eq("id", auth.user.id).maybeSingle();
  return { db, season: season.id, uid: auth.user.id, name: me?.full_name ?? "" };
}
const okDate = (d: string) => /^\d{4}-\d{2}-\d{2}$/.test(d) && d <= todayRiyadh();
const okRate = (v: number | null) => v === null || (Number.isInteger(v) && v >= 0 && v <= 3);

/** يحفظ تقدير اليوم، ويستبدل نقاطه التلقائية إن كان قد قُيّم من قبل. تقديران فارغان يمسحان التقييم. */
export async function rateAction(date: string, studentId: string, h: number | null, m: number | null): Promise<{ error?: string }> {
  try {
    if (!okDate(date) || !okRate(h) || !okRate(m)) return { error: "تقدير غير صالح" };
    const { db, season, uid, name } = await guard(studentId);
    const key = `${date}:${studentId}`;
    const [old, rules] = await Promise.all([getDoc<Tasmee>(db, "tasmee", key), getDoc<PointRules>(db, "rules", "points")]);
    if (old?.tx?.length) {
      const { error } = await db.from("point_transactions").delete().in("id", old.tx).eq("source", "manual");
      if (error) return { error: error.message };
    }
    if (h === null && m === null) await deleteDoc(db, "tasmee", key);
    else {
      const pts = tasmeePoints({ ...DEFAULT_RULES, ...rules }, h, m);
      // نحفظ التقدير أولًا بلا حركات قديمة، حتى لا تبقى نقاط بلا تقدير إن انقطع الاتصال
      const doc: Tasmee = { h, m, by: name, at: new Date().toISOString() };
      await putDoc(db, "tasmee", key, doc);
      if (pts.length) {
        const { data, error } = await db
          .from("point_transactions")
          .insert(pts.map((p) => ({ student_id: studentId, season_id: season, points: p.points, reason: p.reason, source: "manual" as const, created_by: uid })))
          .select("id");
        if (error) return { error: error.message };
        await putDoc(db, "tasmee", key, { ...doc, tx: (data ?? []).map((d) => d.id) });
      }
    }
    revalidatePath("/admin");
    return {};
  } catch (e) {
    return { error: (e as Error).message };
  }
}

export async function saveExamAction(date: string, studentId: string, r: Omit<ExamResult, "by" | "at">): Promise<{ error?: string }> {
  try {
    const { db, name } = await guard(studentId);
    const exam = await getDoc<Exam>(db, "exam", "current");
    if (!exam || exam.date !== date || exam.over) return { error: "الاختبار مغلق" };
    const int = (v: number, a: number, b: number) => Number.isInteger(v) && v >= a && v <= b;
    const ok =
      r.q.length === 5 && r.q.every((q) => q.length === 2 && q.every((v) => int(v, 0, 99))) && int(r.tajweed, 0, 20) && int(r.behaviour, 0, 15) && int(r.attendance, 0, 15) && [r.from, r.to].every(([s, a]) => int(s, 1, 114) && int(a, 1, 286));
    if (!ok) return { error: "درجات غير صالحة" };
    const doc: ExamResult = { from: r.from, to: r.to, q: r.q, tajweed: r.tajweed, behaviour: r.behaviour, attendance: r.attendance, by: name, at: new Date().toISOString() };
    await putDoc(db, "exam_result", `${date}:${studentId}`, doc);
    revalidatePath("/admin/exam");
    return {};
  } catch (e) {
    return { error: (e as Error).message };
  }
}

export interface DayEnd {
  at: string;
  by: string;
  /** من أُرسلت رسالة غيابه، حتى لا تتكرر */
  sent: string[];
}
export interface EndResult {
  error?: string;
  mode: "auto" | "manual" | "trial";
  n: number;
  links: { id: string; name: string; url: string }[];
  /** ما حدث لرسالة الطالب الوهمي في التجربة */
  note?: string;
}

/** ينهي يوم الحلقة ويرسل رسائل الغياب. يقرأ الغياب من القاعدة نفسها لا من شاشة المعلم. */
export async function endDayAction(dayId: string, circleId: string): Promise<EndResult> {
  const none = { mode: "manual" as const, n: 0, links: [] };
  try {
    const { db, season, name } = await guard(undefined, circleId);
    const [{ data: day }, { data: circle }, { data: enrolled }, info, { data: tpl }] = await Promise.all([
      db.from("program_days").select("id, day_date").eq("id", dayId).maybeSingle(),
      db.from("circles").select("id, name").eq("id", circleId).maybeSingle(),
      db.from("student_season_enrollments").select("student_id, students(id, full_name, guardian_phone, status)").eq("season_id", season).eq("circle_id", circleId).eq("status", "active"),
      getProgramInfo(db),
      db.from("whatsapp_templates").select("body").eq("context", "attendance_absent").limit(1).maybeSingle(),
    ]);
    if (!day || !circle || !okDate(day.day_date)) return { ...none, error: "اليوم غير صالح" };
    const students = (enrolled ?? []).flatMap((e) => {
      const s = Array.isArray(e.students) ? e.students[0] : e.students;
      return s && s.status === "active" ? [s] : [];
    });
    const { data: att } = await db.from("attendance_records").select("student_id, program_day_id, status").eq("program_day_id", dayId).in("student_id", students.map((s) => s.id));
    const status = new Map((att ?? []).map((a) => [a.student_id, a.status]));
    if (students.some((s) => !status.get(s.id))) return { ...none, error: "بقي طلاب بلا تحضير" };

    const key = `${day.day_date}:${circleId}`;
    const before = await getDoc<DayEnd>(db, "day_end", key);
    const away = students.filter((s) => status.get(s.id) === "absent" && s.guardian_phone && !before?.sent.includes(s.id));
    const text = (s: { full_name: string }) =>
      fillTemplate(tpl?.body ?? DEFAULT_WHATSAPP_TEMPLATES.attendance_absent, {
        name: s.full_name,
        program: info.program_name,
        mosque: info.mosque_name,
        date: hijriDate(day.day_date),
        day: hijriWeekday(day.day_date).split(" ")[0],
        circle: fullCircle(circle.name),
      });
    let mode: EndResult["mode"] = "trial";
    let sent = away.map((s) => s.id);
    let links: EndResult["links"] = [];
    let note: string | undefined;
    if (isTrial()) {
      if (away.some((s) => s.id === MAJD)) {
        const r = await sendToMajd("absence", { student: "مجد", date: hijriFull(day.day_date), circle: `حلقة ${fullCircle(circle.name)}` });
        note = r.error ? `لم تُرسل رسالة مجد: ${r.error}` : `أُرسلت رسالة غياب مجد إلى جوال التجربة. ${r.note ?? "ولم يُرسل شيء لغيره."}`;
        if (r.error) sent = sent.filter((id) => id !== MAJD);
      }
    } else {
      const res = away.length ? await bulkSendWhatsappAction(away.map((s) => ({ studentId: s.id, phone: s.guardian_phone, message: text(s) }))) : null;
      mode = res && !res.fallback ? "auto" : "manual";
      sent = res?.sent ?? [];
      links = away.filter((s) => !sent.includes(s.id)).map((s) => ({ id: s.id, name: s.full_name, url: buildWaMeLink(s.guardian_phone, text(s)) }));
    }
    const doc: DayEnd = { at: new Date().toISOString(), by: name, sent: [...(before?.sent ?? []), ...sent] };
    await putDoc(db, "day_end", key, doc);
    revalidatePath("/admin");
    return { mode, n: Math.max(sent.length, note ? 1 : 0), links, note };
  } catch (e) {
    return { ...none, error: (e as Error).message };
  }
}

/** درجات الاختبار السابقة للطالب، لتبدأ خانة «من» من حيث انتهى */
export async function lastExamRangeAction(studentId: string): Promise<Pick<ExamResult, "from" | "to"> | null> {
  const { db } = await guard(studentId);
  const docs = await listDocs<ExamResult>(db, "exam_result", { suffix: `:${studentId}` });
  const last = docs.at(-1)?.value;
  return last ? { from: last.from, to: last.to } : null;
}
