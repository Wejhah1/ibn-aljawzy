import "server-only";
import { endAfter, type Pos } from "@/lib/id/mushaf";
import { rowsOf, type PersonRows } from "@/lib/trial-student";
import { effect, startOf, withDay, type Ledger, type Part } from "@/lib/plan";

/**
 * حلقة صباحية وهمية بأربعة طلاب في نسخة التجربة فقط، ليُرى قسمها قبل إنشائها. لا تُكتب في القاعدة،
 * وتختفي متى أُنشئت حلقة صباحية حقيقية. أولهم على جوال التجربة نفسه، فيرى المجرّب بوابة أهله.
 */
type Row = Record<string, unknown>;
const id = (n: number) => `00000000-0000-4000-8000-0000000009${n}`;
export const MORNING_CIRCLE = id(80);
const KIDS: { id: string; name: string; h: number; m: number; from: [Pos, Pos] }[] = [
  { id: id(81), name: "يوسف رحمن (مثال)", h: 1, m: 2, from: [[5, 1], [2, 1]] },
  { id: id(82), name: "بلال أحمد (مثال)", h: 1, m: 1, from: [[36, 1], [18, 1]] },
  { id: id(83), name: "حمزة خان (مثال)", h: 0.5, m: 1, from: [[67, 1], [58, 1]] },
  { id: id(84), name: "إبراهيم علي (مثال)", h: 0.5, m: 1, from: [[55, 1], [51, 1]] },
];

export function morningPeople(phone: string, season: Row, shape: Row): PersonRows[] {
  const circle = { ...shape, id: MORNING_CIRCLE, name: "الحلقة الصباحية الجاليات", season_id: season.id, teacher_name: null, teacher_phone: null, is_active: true };
  return KIDS.map((k, i) => rowsOf({ id: k.id, enrollment: id(91 + i), code: `99${i + 1}`, name: k.name, guardian: null, phone: i ? "" : phone, notes: "مثال في نسخة التجربة" }, season, circle));
}

type Day = { id: string; day_date: string };
const mark = (d: number, kid: number) => ((d + kid * 4) % 11 === 5 ? "absent" : (d + kid * 3) % 9 === 4 ? "late" : (d + kid) % 17 === 9 ? "excused" : "present");

export const morningAttendance = (days: Day[], season: Row): Row[] =>
  KIDS.flatMap((k, i) =>
    days.map((d, n) => ({ id: `${d.id}:${k.id}`, student_id: k.id, program_day_id: d.id, season_id: season.id, status: mark(n, i), note: null, recorded_at: `${d.day_date}T05:00:00Z`, program_days: { day_date: d.day_date }, seasons: { name: season.name } }))
  );

/** ما كان المعلم سيكتبه: تسميع كل يوم ومنهج كل طالب وتعويضه */
export function morningDocs(kind: string, days: Day[]): { key: string; value: Row }[] {
  if (kind === "plan") return KIDS.map((k) => ({ key: k.id, value: { h: k.h, m: k.m, log: [[days[0]?.day_date ?? "2026-01-01", k.h, k.m]] } }));
  if (kind === "student_extra") return KIDS.map((k, i) => ({ key: k.id, value: { juz: [6, 3, 1, 1][i] } }));
  if (kind !== "tasmee" && kind !== "makeup") return [];
  const out: { key: string; value: Row }[] = [];
  KIDS.forEach((k, i) => {
    let ledger: Ledger = { d: {} };
    days.forEach((d, n) => {
      const status = mark(n, i);
      if (status === "absent" || status === "excused") return;
      const part = (p: Part, need: number, first: Pos, r: number) => {
        const { at } = startOf(ledger, p, d.day_date);
        const f = at ?? first;
        const heard = (n + i) % 6 === 2 && need > 0.5 ? need / 2 : need;
        const x = { r, p: heard, f, t: endAfter(f, heard, 1) };
        return { x, delta: effect(need, r, heard) };
      };
      const h = part("h", k.h, k.from[0], [0, 1, 0, 2, 0, 1, 3][(n + i) % 7]);
      const m = part("m", k.m, k.from[1], [1, 0, 0, 1, 2][(n + i) % 5]);
      ledger = withDay(ledger, d.day_date, { h, m });
      const heard = (v: typeof h, need: number) => ({ p: v.x.p, n: need, o: 0, f: v.x.f, t: v.x.t });
      out.push({ key: `${d.day_date}:${k.id}`, value: { h: h.x.r, m: m.x.r, hx: heard(h, k.h), mx: heard(m, k.m), by: "مثال", at: `${d.day_date}T05:00:00Z` } });
    });
    if (kind === "makeup") out.push({ key: k.id, value: ledger as unknown as Row });
  });
  return kind === "makeup" ? out.filter((o) => !o.key.includes(":")) : out;
}
