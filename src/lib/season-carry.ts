import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/types";
import { getDoc, listDocs, putDoc, putDocs } from "@/lib/docs";
import type { Registration } from "@/lib/registration";
import { CARRIED, type SeasonMark } from "@/lib/roster";
import { todayRiyadh } from "@/lib/date";

type Db = SupabaseClient<Database>;
const chunks = <T,>(list: T[], size = 100) => Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, (i + 1) * size));
/** يوقف النقل عند أول خطأ، فلا يبدأ موسم ناقص */
function must<T>(r: { data: T; error: { message: string } | null }) {
  if (r.error) throw new Error(r.error.message);
  return r.data;
}

/**
 * ينقل الحلقات والطلاب والمجموعات وإعداد نقاط الحضور (والنقاط إن طُلبت) من موسم إلى موسم لم يبدأ.
 * يُعاد بأمان: ما نُقل من قبل يُحدَّث ولا يتكرر.
 */
async function carrySeason(db: Db, from: string, to: string, o: { circles: boolean; points: boolean }) {
  const enrolled = (season: string) => db.from("student_season_enrollments").select("student_id, circle_id, group_id, total_points").eq("season_id", season);
  const [oldE, newE, students, circles, settings, next] = await Promise.all([
    enrolled(from).then(must),
    enrolled(to).then(must),
    db.from("students").select("id").eq("status", "active").then(must),
    db.from("circles").select("*").then(must),
    db.from("attendance_auto_points_settings").select("is_enabled, points_present, points_late, points_excused, points_absent").eq("season_id", from).maybeSingle().then(must),
    db.from("seasons").select("start_date").eq("id", to).single().then(must),
  ]);
  const old = new Map((oldE ?? []).map((e) => [e.student_id, e]));

  // نسخة من كل حلقة، حتى التي لا طلاب فيها بعد
  const circleOf = new Map<string, string>();
  if (o.circles) {
    const used = new Set((oldE ?? []).map((e) => e.circle_id));
    const source = (circles ?? []).filter((c) => c.season_id === from || used.has(c.id));
    const have = new Map((circles ?? []).filter((c) => c.season_id === to).map((c) => [c.name, c.id]));
    const missing = [...new Map(source.filter((c) => !have.has(c.name)).map((c) => [c.name, c])).values()];
    if (missing.length) {
      const made = must(
        await db
          .from("circles")
          .insert(missing.map((c) => ({ name: c.name, color_token: c.color_token, leader_name: c.leader_name, leader_phone: c.leader_phone, teacher_name: c.teacher_name, teacher_phone: c.teacher_phone, meeting_url: c.meeting_url, is_active: c.is_active, season_id: to })))
          .select("id, name")
      );
      for (const c of made ?? []) have.set(c.name, c.id);
    }
    for (const c of source) circleOf.set(c.id, have.get(c.name)!);
  }

  // كل طالب منتظم الآن، في حلقته ومجموعته الآن
  const there = new Set((newE ?? []).map((e) => e.student_id));
  const places = new Map<string, { circle_id: string | null; group_id: string | null; ids: string[] }>();
  const add: { student_id: string; season_id: string; circle_id: string | null; group_id: string | null }[] = [];
  for (const { id } of students ?? []) {
    const e = old.get(id);
    const place = { circle_id: (e?.circle_id && circleOf.get(e.circle_id)) || null, group_id: e?.group_id ?? null };
    if (!there.has(id)) add.push({ student_id: id, season_id: to, ...place });
    else {
      const k = `${place.circle_id}:${place.group_id}`;
      const p = places.get(k) ?? { ...place, ids: [] };
      p.ids.push(id);
      places.set(k, p);
    }
  }
  for (const p of places.values())
    for (const ids of chunks(p.ids)) must(await db.from("student_season_enrollments").update({ circle_id: p.circle_id, group_id: p.group_id }).eq("season_id", to).in("student_id", ids));
  if (add.length) must(await db.from("student_season_enrollments").insert(add));
  // من انقطع بعد تجهيز الموسم لا يدخله
  const active = new Set((students ?? []).map((s) => s.id));
  for (const ids of chunks([...there].filter((id) => !active.has(id)))) must(await db.from("student_season_enrollments").delete().eq("season_id", to).in("student_id", ids));

  if (settings) must(await db.from("attendance_auto_points_settings").upsert({ season_id: to, ...settings }, { onConflict: "season_id" }));

  // النقاط حركةٌ لا رقم: القاعدة تعيد حساب المجموع من الحركات عند كل نقطة جديدة.
  // وتاريخها قبل الموسم وقبل اليوم، حتى لا تُحسب مما كُسب اليوم ولا في تقارير الأسبوع.
  must(await db.from("point_transactions").delete().eq("season_id", to).eq("reason", CARRIED));
  if (o.points) {
    const rows = (oldE ?? []).filter((e) => active.has(e.student_id) && e.total_points);
    const today = todayRiyadh();
    const before = new Date(`${next!.start_date < today ? next!.start_date : today}T12:00:00Z`);
    before.setUTCDate(before.getUTCDate() - 1);
    const { data: auth } = await db.auth.getUser();
    if (rows.length)
      must(
        await db.from("point_transactions").insert(
          rows.map((e) => ({ student_id: e.student_id, season_id: to, points: e.total_points, source: "manual" as const, reason: CARRIED, created_by: auth.user?.id ?? null, created_at: before.toISOString() }))
        )
      );
  }
}

/** حساب كل معلم، والتسجيل المفتوح، ينتقلان إلى الحلقة بالاسم نفسه في الموسم الذي صار حاليًا */
async function relink(db: Db, seasonId: string) {
  const [links, reg, circles] = await Promise.all([
    listDocs<{ circleId: string }>(db, "teacher"),
    getDoc<Registration>(db, "registration", "current"),
    db.from("circles").select("id, name, season_id").then(must),
  ]);
  const same = (id: string) => {
    const now = circles?.find((c) => c.id === id);
    return now && now.season_id !== seasonId ? circles?.find((c) => c.season_id === seasonId && c.name === now.name)?.id : undefined;
  };
  await putDocs(db, "teacher", links.flatMap((l) => (same(l.value.circleId) ? [{ key: l.key, value: { ...l.value, circleId: same(l.value.circleId)! } }] : [])));
  if (reg?.circles.some((c) => same(c.id))) await putDoc(db, "registration", "current", { ...reg, circles: reg.circles.map((c) => ({ ...c, id: same(c.id) ?? c.id })) });
}

/** يجعل الموسم حاليًا. الموسم المجهّز يُنقل إليه أولًا، فإن تعذّر النقل بقي الموسم الحالي كما هو. */
export async function startSeason(db: Db, seasonId: string, by: string) {
  const [prev, mark] = await Promise.all([db.from("seasons").select("id").eq("status", "current").maybeSingle().then(must), getDoc<SeasonMark>(db, "season", seasonId)]);
  if (prev?.id === seasonId) return;
  // إن لم يكن هناك موسم حالي فالنقل من آخر موسم سابق
  const from = prev?.id ?? (mark?.carry && must(await db.from("seasons").select("id").neq("id", seasonId).order("start_date", { ascending: false }).limit(1).maybeSingle())?.id);
  if (mark?.carry && from) await carrySeason(db, from, seasonId, mark.carry);
  must(await db.rpc("set_current_season", { p_season_id: seasonId }));
  if (mark?.carry) {
    const old = prev && (await getDoc<SeasonMark>(db, "season", prev.id));
    await putDocs(db, "season", [{ key: seasonId, value: {} satisfies SeasonMark }, ...(prev && !old?.endedAt ? [{ key: prev.id, value: { endedAt: new Date().toISOString(), by } satisfies SeasonMark }] : [])]);
  }
  // العودة إلى موسم سابق تفتحه من جديد
  else if (mark?.endedAt) await putDoc(db, "season", seasonId, { ...mark, endedAt: undefined } satisfies SeasonMark);
  await relink(db, seasonId);
}
