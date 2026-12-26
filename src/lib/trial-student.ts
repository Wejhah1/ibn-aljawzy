import "server-only";
import { MAJD } from "@/lib/trial-id";

/**
 * يضيف «مجد» إلى نتائج القراءة فقط: نطبّق عليه تصفية الطلب نفسها، ونعيد أعمدته المطلوبة،
 * كأنه صف في القاعدة. لا يُكتب منه شيء في جداول الطلاب.
 */
type Row = Record<string, unknown>;
export interface PersonRows {
  students: Row;
  student_season_enrollments: Row;
}
const ENROLLMENT = "00000000-0000-4000-8000-000000000998";

export const majdRows = (phone: string, season: Row, circle: Row | null) =>
  rowsOf({ id: MAJD, enrollment: ENROLLMENT, code: "999", name: "مجد", guardian: "ولي مجد", phone, notes: "طالب وهمي لتجربة واتساب" }, season, circle);

export function rowsOf(o: { id: string; enrollment: string; code: string; name: string; guardian: string | null; phone: string; notes: string }, season: Row, circle: Row | null): PersonRows {
  const at = "2026-12-25T06:00:00Z";
  const enrollment: Row = {
    id: o.enrollment,
    student_id: o.id,
    season_id: season.id,
    circle_id: circle?.id ?? null,
    group_id: null,
    status: "active",
    total_points: 0,
    enrolled_at: at,
    created_at: at,
    updated_at: at,
    seasons: season,
    circles: circle,
    groups: null,
  };
  const student: Row = {
    id: o.id,
    code: o.code,
    full_name: o.name,
    first_name: o.name.split(" ")[0],
    father_name: null,
    family_name: null,
    guardian_name: o.guardian,
    guardian_phone: o.phone,
    guardian_relation: "الأب",
    status: "active",
    photo_url: null,
    birth_date: null,
    id_type: null,
    national_id: null,
    nationality: null,
    personal_number: null,
    address: null,
    notes: o.notes,
    created_at: at,
    updated_at: at,
    student_season_enrollments: [enrollment],
  };
  return { students: student, student_season_enrollments: { ...enrollment, students: student } };
}

/** يقسم على الفواصل خارج الأقواس */
function split(s: string) {
  const out: string[] = [];
  let depth = 0;
  let cur = "";
  for (const c of s) {
    if (c === "(") depth++;
    if (c === ")") depth--;
    if (c === "," && !depth) {
      out.push(cur);
      cur = "";
    } else cur += c;
  }
  if (cur) out.push(cur);
  return out;
}

function test(value: unknown, f: string): boolean {
  if (f.startsWith("not.")) return !test(value, f.slice(4));
  const i = f.indexOf(".");
  const op = f.slice(0, i);
  const arg = f.slice(i + 1);
  const v = value === null || value === undefined ? null : String(value);
  if (op === "eq") return v === arg;
  if (op === "neq") return v !== null && v !== arg;
  if (op === "is") return arg === "null" ? v === null : v === arg;
  if (op === "in") return v !== null && split(arg.slice(1, -1)).some((x) => x.replace(/^"|"$/g, "") === v);
  if (op === "ilike" || op === "like") {
    if (v === null) return false;
    const re = arg.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/[%*]/g, ".*");
    return new RegExp(`^${re}$`, op === "ilike" ? "i" : "").test(v);
  }
  if (v !== null && (op === "gte" || op === "gt" || op === "lte" || op === "lt")) return op === "gte" ? v >= arg : op === "gt" ? v > arg : op === "lte" ? v <= arg : v < arg;
  return false; // عامل لا نعرفه: لا نضيفه
}

const SKIP = new Set(["select", "order", "limit", "offset", "columns"]);
function matches(row: Row, q: URLSearchParams) {
  for (const [k, f] of q) {
    if (SKIP.has(k)) continue;
    if (k === "or") {
      const any = split(f.slice(1, -1)).some((c) => {
        const i = c.indexOf(".");
        return test(row[c.slice(0, i)], c.slice(i + 1));
      });
      if (!any) return false;
    } else {
      const [a, b] = k.split(".");
      if (!test(b ? (row[a] as Row | null)?.[b] : row[a], f)) return false;
    }
  }
  return true;
}

function pick(row: Row, select: string): Row {
  const out: Row = {};
  for (const part of split(select.replace(/\s/g, ""))) {
    if (part === "*") {
      for (const [k, v] of Object.entries(row)) if (v === null || typeof v !== "object") out[k] = v;
      continue;
    }
    const m = part.match(/^(?:(\w+):)?(\w+)(?:!\w+)*(?:\((.*)\))?$/);
    if (!m) continue;
    const v = row[m[2]] ?? null;
    out[m[1] ?? m[2]] = m[3] === undefined || v === null ? v : Array.isArray(v) ? v.map((x) => pick(x as Row, m[3])) : pick(v as Row, m[3]);
  }
  return out;
}

/** صف مجد كما يطلبه الاستعلام، أو null إن لم تنطبق عليه التصفية */
export function majdFor(rows: PersonRows, table: string, url: URL): Row | null {
  return table === "students" || table === "student_season_enrollments" ? asked(rows[table], url) : null;
}
/** الصف بأعمدته المطلوبة إن وافق التصفية */
export function asked(row: Row, url: URL): Row | null {
  if (Number(url.searchParams.get("offset") ?? 0) > 0) return null;
  return matches(row, url.searchParams) ? pick(row, url.searchParams.get("select") ?? "*") : null;
}

/** يضعه في مكانه من الترتيب المطلوب */
export function insertMajd(list: Row[], row: Row, url: URL) {
  const key = url.searchParams.get("order")?.split(".")[0];
  const at = key ? list.findIndex((r) => String(r[key] ?? "").localeCompare(String(row[key] ?? ""), "ar") > 0) : -1;
  const limit = Number(url.searchParams.get("limit") ?? 0);
  const out = [...list];
  out.splice(at < 0 ? (limit && list.length >= limit ? 0 : list.length) : at, 0, row);
  return out;
}
