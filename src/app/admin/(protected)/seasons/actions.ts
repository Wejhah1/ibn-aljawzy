"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { deleteDoc, getDoc, putDoc } from "@/lib/docs";
import type { SeasonMark } from "@/lib/roster";
import { startSeason } from "@/lib/season-carry";
import { getTeacherCircle } from "@/lib/teacher";
import { isTrial } from "@/lib/trial";
import { syncDayAttendancePoints } from "@/lib/auto-points";
import { todayRiyadh } from "@/lib/date";
import type { Exam } from "@/lib/exam";

type Db = Awaited<ReturnType<typeof createClient>>;
type Result = { error?: string; trial?: boolean };

/** المواسم للإدارة وحدها، لا لحسابات المعلمين */
async function manager(db: Db) {
  const { data: auth } = await db.auth.getUser();
  if (!auth.user) throw new Error("سجّل الدخول من جديد.");
  const [{ data: me }, teacher] = await Promise.all([db.from("profiles").select("full_name, role, is_active").eq("id", auth.user.id).maybeSingle(), getTeacherCircle(db, auth.user.id)]);
  if (!me?.is_active || (me.role !== "admin" && teacher)) throw new Error("المواسم للإدارة فقط.");
  return me.full_name;
}
const isDate = (d: string) => /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(d));
function checkDates(name: string, start: string, end: string, off: number[]) {
  if (!name || !isDate(start) || !isDate(end)) return "اكتب اسم الموسم وفترته.";
  if (end <= start) return "آخر يوم يجب أن يكون بعد أول يوم.";
  if (Date.parse(end) - Date.parse(start) > 400 * 86_400_000) return "الفترة أطول من سنة، راجع التاريخين.";
  if (off.length === 7) return "اترك يومًا واحدًا على الأقل للدراسة.";
  return null;
}
const cleanOff = (off: number[]) => [...new Set(off)].filter((d) => Number.isInteger(d) && d >= 0 && d <= 6).sort();

/** ينشئ الموسم مجهّزًا، ثم يبدؤه إن طُلب. وإن تعذّر البدء بقي مجهّزًا ويُبدأ من صفحته. */
export async function createSeasonAction(v: { name: string; start: string; end: string; off: number[]; circles: boolean; points: boolean; now: boolean }): Promise<Result & { id?: string }> {
  try {
    const name = v.name.trim();
    const off = cleanOff(v.off);
    const bad = checkDates(name, v.start, v.end, off);
    if (bad) return { error: bad };
    const db = await createClient();
    const by = await manager(db);
    const { data: prev } = await db.from("seasons").select("end_date").eq("status", "current").maybeSingle();
    // التسميع وإنهاء اليوم محفوظة بالتاريخ، فلا يتقاسم موسمان يومًا مضى
    const used = prev && (prev.end_date < todayRiyadh() ? prev.end_date : todayRiyadh());
    if (used && v.start < used) return { error: "أول يوم يقع داخل الموسم الحالي. اختر يومًا بعده." };
    if (isTrial()) return { trial: true };
    const { data: id, error } = await db.rpc("create_season", { p_name: name, p_start_date: v.start, p_end_date: v.end, p_weekly_off_days: off, p_carry_over_points: false, p_set_as_current: false });
    if (error || !id) return { error: "تعذّر إنشاء الموسم، ولم يتغيّر شيء. حاول مرة أخرى." };
    await putDoc(db, "season", id, { carry: { circles: v.circles, points: v.points } } satisfies SeasonMark);
    const failed = v.now && (await startSeason(db, id, by).then(() => false, (e) => (console.error("بدء الموسم:", e), true)));
    revalidatePath("/", "layout");
    return { id, error: failed ? "جُهّز الموسم ولم يبدأ، والموسم الحالي كما هو. اضغط «ابدأ هذا الموسم» مرة أخرى." : undefined };
  } catch (e) {
    revalidatePath("/", "layout");
    return { error: (e as Error).message };
  }
}

/** يبدأ موسمًا مجهّزًا، أو يعيد موسمًا سابقًا ليكون الحالي */
export async function startSeasonAction(seasonId: string): Promise<Result> {
  try {
    const db = await createClient();
    const by = await manager(db);
    if (isTrial()) return { trial: true };
    await startSeason(db, seasonId, by);
    revalidatePath("/", "layout");
    return {};
  } catch (e) {
    console.error("بدء الموسم:", e);
    return { error: "تعذّر بدء الموسم. حاول مرة أخرى، وما نُقل لن يتكرر." };
  }
}

/** إنهاء الموسم الحالي: يتوقف التحضير والنقاط، ويبقى كل شيء معروضًا. ويُتراجع عنه في أي وقت. */
export async function endSeasonAction(seasonId: string, ended: boolean): Promise<Result> {
  try {
    const db = await createClient();
    const by = await manager(db);
    const old = await getDoc<SeasonMark>(db, "season", seasonId);
    await putDoc(db, "season", seasonId, (ended ? { ...old, endedAt: new Date().toISOString(), by } : { ...old, endedAt: undefined }) satisfies SeasonMark);
    revalidatePath("/", "layout");
    return {};
  } catch (e) {
    return { error: (e as Error).message };
  }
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
  const off = cleanOff(v.off);
  const bad = checkDates(name, v.start, v.end, off);
  if (bad) return fail(bad);

  try {
    const db = await createClient();
    try {
      await manager(db);
    } catch (e) {
      return fail((e as Error).message);
    }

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

/** نقاط الحضور تتبع اليوم: لا نقاط ولا خصم في يوم إجازة */
async function dayPoints(db: Db, days: { id: string; season_id: string; day_date: string }[] | null, holiday: boolean) {
  if (isTrial()) return undefined;
  try {
    for (const d of (days ?? []).filter((x) => x.day_date <= todayRiyadh())) await syncDayAttendancePoints(db, d, holiday);
  } catch (e) {
    console.error("نقاط يوم الإجازة:", e);
    return "حُفظت الإجازة ولم تُحدّث نقاط الحضور، أعد المحاولة";
  }
}

export async function toggleHolidayAction(dayId: string, isHoliday: boolean, note?: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("program_days")
    .update({ is_holiday: isHoliday, note: isHoliday ? note || null : null })
    .eq("id", dayId)
    .select("id, season_id, day_date");
  const points = error ? undefined : await dayPoints(supabase, data, isHoliday);
  revalidatePath("/", "layout");
  return { error: error?.message ?? points, trial: isTrial() };
}

export async function markHolidayRangeAction(
  seasonId: string,
  startDate: string,
  endDate: string,
  note: string
): Promise<{ error?: string; count?: number; trial?: boolean }> {
  if (!startDate || !endDate || endDate < startDate) return { error: "فترة غير صالحة." };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("program_days")
    .update({ is_holiday: true, note: note || null })
    .eq("season_id", seasonId)
    .gte("day_date", startDate)
    .lte("day_date", endDate)
    .select("id, season_id, day_date");

  if (error) return { error: error.message };
  const points = await dayPoints(supabase, data, true);
  if (points) return { error: points };

  revalidatePath("/", "layout");
  return { count: data?.length ?? 0, trial: isTrial() };
}

export async function deleteSeasonPermanentlyAction(seasonId: string) {
  const supabase = await createClient();
  const { error } = await supabase.rpc("delete_season_permanently", { p_season_id: seasonId });
  if (!error) await deleteDoc(supabase, "season", seasonId).catch(() => {});
  revalidatePath("/", "layout");
  return { error: error?.message, trial: isTrial() };
}
