import { createClient } from "@/lib/supabase/server";
import { hijriDay, todayRiyadh } from "@/lib/date";
import { getAttendance, getTasmee } from "@/lib/days";
import { getSeason } from "@/lib/roster";
import type { SeasonRow } from "@/lib/id/list-boards";
import { SCORE } from "@/lib/tasmee";
import { SeasonSheetClient, type SortKey } from "./season-sheet-client";

const one = <T,>(v: T | T[] | null) => (Array.isArray(v) ? (v[0] ?? null) : v);
const ISO = /^\d{4}-\d{2}-\d{2}$/;
const back = (iso: string, stop: (iso: string, d: Date) => boolean) => {
  const d = new Date(`${iso}T12:00:00Z`);
  for (let k = 0; k < 31 && !stop(d.toISOString().slice(0, 10), d); k++) d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
};

export default async function SeasonSheetPage({ searchParams }: PageProps<"/admin/reports/print">) {
  const q = await searchParams;
  const str = (k: string) => (typeof q[k] === "string" ? (q[k] as string) : "");
  const db = await createClient();
  const season = await getSeason(db, str("season") || undefined);
  if (!season)
    return (
      <main className="pad">
        <p className="wcard text-center">لا يوجد موسم لعرض كشفه.</p>
      </main>
    );

  const today = todayRiyadh();
  const first = season.start_date;
  const last = today > season.end_date ? season.end_date : today < first ? first : today;
  const inside = (v: string, or: string) => (ISO.test(v) && v >= first && v <= last ? v : or);
  const from = inside(str("from"), first);
  const to = inside(str("to"), last);

  const [{ data: groups }, { data: days }, { data: enrollments }] = await Promise.all([
    db.from("groups").select("id, name").order("name"),
    db.from("program_days").select("id, day_date").eq("season_id", season.id).eq("is_holiday", false).gte("day_date", from).lte("day_date", to).order("day_date"),
    db.from("student_season_enrollments").select("student_id, total_points, circle_id, group_id, students(code, full_name, status), circles(name)").eq("season_id", season.id).eq("status", "active"),
  ]);
  const ids = (enrollments ?? []).map((e) => e.student_id);
  const [attendance, tasmee, { data: flags }] = await Promise.all([
    ids.length ? getAttendance(db, days ?? []) : [],
    ids.length ? getTasmee(db, (days ?? []).map((d) => ({ id: d.id, date: d.day_date }))) : [],
    ids.length ? db.from("student_flags").select("student_id, flags(name)").in("student_id", ids).eq("is_resolved", false) : { data: [] },
  ]);
  const marks = new Map<string, Record<string, number>>();
  for (const a of attendance) {
    const m = marks.get(a.student_id) ?? {};
    m[a.status] = (m[a.status] ?? 0) + 1;
    marks.set(a.student_id, m);
  }
  const heard = new Map<string, { h: number[]; m: number[]; times: number }>();
  for (const t of tasmee) {
    if (t.h === null && t.m === null) continue;
    const x = heard.get(t.student) ?? { h: [], m: [], times: 0 };
    x.times++;
    if (t.h !== null) x.h.push(SCORE[t.h]);
    if (t.m !== null) x.m.push(SCORE[t.m]);
    heard.set(t.student, x);
  }
  const flagsOf = new Map<string, string[]>();
  for (const f of flags ?? []) {
    const name = one(f.flags)?.name;
    if (name) flagsOf.set(f.student_id, [...(flagsOf.get(f.student_id) ?? []), name]);
  }
  const rows: SeasonRow[] = (enrollments ?? []).flatMap((e) => {
    const s = one(e.students);
    if (!s || (!season.past && s.status !== "active")) return [];
    const { present = 0, late = 0, excused = 0, absent = 0 } = marks.get(e.student_id) ?? {};
    // المستأذن لا يُحسب عليه، كما في بقية التقارير
    const counted = present + late + absent;
    return [{ id: e.student_id, code: s.code, name: s.full_name, circleId: e.circle_id, circle: one(e.circles)?.name ?? null, groupId: e.group_id, present, late, excused, absent, rate: counted ? Math.round(((present + late) / counted) * 100) : null, points: e.total_points, flags: flagsOf.get(e.student_id) ?? [], heard: heard.get(e.student_id)?.times ?? 0, h: heard.get(e.student_id)?.h ?? [], m: heard.get(e.student_id)?.m ?? [] }];
  });

  const sort = str("sort");
  return (
    <SeasonSheetClient
      key={`${season.id}${from}${to}`}
      season={{ id: season.id, name: season.name, past: season.past, first, last }}
      seasonParam={str("season")}
      from={from}
      to={to}
      days={days?.length ?? 0}
      week={season.past ? null : inside(back(last, (_, d) => d.getUTCDay() === 0), first)}
      month={season.past ? null : inside(back(last, (iso) => hijriDay(iso) === "1"), first)}
      groups={(groups ?? []).filter((g) => rows.some((r) => r.groupId === g.id))}
      rows={rows}
      initial={{ circle: str("circle"), group: str("group"), sort: (["name", "points", "attendance", "absent", "tasmee", "unheard"].includes(sort) ? sort : "circle") as SortKey, view: str("view") === "paper" ? "paper" : str("view") === "tasmee" ? "tasmee" : "days" }}
    />
  );
}
