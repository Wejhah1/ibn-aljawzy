import "server-only";
import { cache } from "react";
import { randomUUID } from "node:crypto";
import { asked, insertMajd, majdFor, majdRows, type PersonRows } from "@/lib/trial-student";
import { morningAttendance, morningDocs, morningPeople } from "@/lib/trial-morning";
import { isMorning } from "@/lib/id/circles";
import { MAJD } from "@/lib/trial-id";

/**
 * وضع التجربة (روابط المعاينة فقط، ويُطفأ وحده في الموقع الرسمي).
 *
 * المعاينة تقرأ قاعدة البيانات الحقيقية نفسها، فنمنع منها أي تعديل على بيانات الطلاب وأي رسالة
 * أو إشعار للأهل. الحضور والنقاط التي تُسجَّل أثناء التجربة تُحفظ جانبًا في app_settings تحت
 * trial: وتُركَّب فوق البيانات عند القراءة، فيرى المجرّب ما فعله، والموقع الرسمي لا يراه.
 */
export const isTrial = () => process.env.VERCEL_ENV === "preview" || process.env.SITE_TRIAL === "1";

export const TRIAL_PREFIX = "trial:";

type Row = Record<string, unknown>;
const ATT = `${TRIAL_PREFIX}overlay:attendance`;
const PTS = `${TRIAL_PREFIX}overlay:points`;
/** إعداد نقاط الحضور كما ضبطه المجرّب، مفتاحه الموسم */
const AUTO = `${TRIAL_PREFIX}overlay:attendance-points`;
/** أخبار المجرّب، مفتاحها معرّف الخبر، و gone لما حذفه */
const NEWS = `${TRIAL_PREFIX}overlay:news`;
/** محادثة الطالب الوهمي في واتساب، انظر whatsapp-inbox.ts */
export const TRIAL_NOTES = `${TRIAL_PREFIX}overlay:notes`;
const READ_RPC = /\/rpc\/(public_|is_staff|is_admin)/;

const json = (value: unknown, status = 200, headers?: HeadersInit) =>
  new Response(value === undefined ? null : JSON.stringify(value), {
    status: value === undefined ? 204 : status,
    headers: { "Content-Type": "application/json", ...headers },
  });

/* ---------- مخزن التجربة ---------- */
const store = (query: string, init?: RequestInit) => {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY!;
  return fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/app_settings${query}`, {
    ...init,
    cache: "no-store",
    headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json", ...init?.headers },
  });
};
const readStore = cache(async (category: string): Promise<Row[]> => {
  // القاعدة لا تعيد أكثر من ألف صف في المرة، والنقاط التلقائية تتجاوزها في أيام
  const out: Row[] = [];
  for (let at = 0; ; at += 1000) {
    const res = await store(`?category=eq.${encodeURIComponent(category)}&select=value&order=updated_at.desc,key&limit=1000&offset=${at}`);
    if (!res.ok) return out;
    const rows = (await res.json()) as { value: Row }[];
    out.push(...rows.map((r) => r.value));
    if (rows.length < 1000) return out;
  }
});
const dropStore = (category: string, keys: string[]) => store(`?category=eq.${encodeURIComponent(category)}&key=in.(${keys.join(",")})`, { method: "DELETE" });
const autoKey = (day: unknown, student: unknown) => `auto_${day}_${student}`;

/** ما تفعله mark_attendance في القاعدة: تستبدل نقاط هذا اليوم لهذا الطالب ولا تضيف فوقها */
async function trialAutoPoints(day: string, student: string, status: string) {
  const [d] = await raw(`program_days?id=eq.${day}&select=season_id`);
  const season = String(d?.season_id ?? "");
  const [mine, [real]] = await Promise.all([readStore(AUTO), raw(`attendance_auto_points_settings?season_id=eq.${season}&select=*`)]);
  const s = mine.find((r) => r.season_id === season) ?? real;
  const points = s?.is_enabled ? Number(s[`points_${status}`] ?? 0) : 0;
  const id = autoKey(day, student);
  if (!points) return void (await dropStore(PTS, [id]));
  await writeStore(PTS, [{ key: id, value: { id, student_id: student, season_id: season, points, source: "auto_attendance", reason: "نقاط تلقائية للحضور", created_by: null, created_at: new Date().toISOString(), attendance_records: { status } } }]);
}
const writeStore = (category: string, rows: { key: string; value: Row }[]) =>
  store("?on_conflict=category,key", {
    method: "POST",
    headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
    body: JSON.stringify(rows.map((r) => ({ category, ...r, updated_at: new Date().toISOString() }))),
  });

/** إعداد واتساب التجربة (الجوال المستلم والربط)، يُكتب من صفحة «تجربة واتساب» */
export const TRIAL_WA = `${TRIAL_PREFIX}site:whatsapp`;
const raw = async (query: string): Promise<Row[]> => {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY!;
  const r = await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/${query}`, { cache: "no-store", headers: { apikey: key, Authorization: `Bearer ${key}` } });
  return r.ok ? r.json() : [];
};
/** الطلاب الوهميون: مجد، ويظهر بعد كتابة جوال التجربة، وحلقة الصباح ما دام المجمع لم ينشئ حلقته */
const getPeople = cache(async () => {
  // في القسم نفسه صف آخر لمفتاح الرسائل النصية، بلا جوال
  const phone = (await readStore(TRIAL_WA)).find((r) => r.phone)?.phone;
  const [season, circles] = await Promise.all([raw("seasons?status=eq.current&select=*&limit=1"), raw("circles?is_active=eq.true&select=*")]);
  if (!season[0]) return { majd: null, morning: [] as PersonRows[], season: null };
  const mine = circles.filter((c) => !c.season_id || c.season_id === season[0].id);
  const circle = mine.find((c) => String(c.name).includes("باز")) ?? mine[0] ?? null;
  return {
    majd: typeof phone === "string" ? majdRows(phone, season[0], circle) : null,
    morning: mine.some((c) => isMorning(String(c.name))) ? [] : morningPeople(typeof phone === "string" ? phone : "", season[0], mine[0] ?? {}),
    season: season[0],
  };
});
/** أيام الدراسة الماضية، لحضور حلقة الصباح الوهمية وتسميعها */
const pastDays = cache(async (season: string) =>
  (await raw(`program_days?season_id=eq.${season}&is_holiday=eq.false&day_date=lt.${new Date(Date.now() + 3 * 3600_000).toISOString().slice(0, 10)}&select=id,day_date&order=day_date.desc&limit=30`)).reverse() as { id: string; day_date: string }[]
);
/** سجلات الطلاب الوهميين التي يطلبها الاستعلام */
async function morningRows(table: string, url: URL): Promise<Row[]> {
  const category = url.searchParams.get("category") ?? "";
  const kind = category.match(/^eq\.trial:site:(tasmee|plan|makeup|student_extra)$/)?.[1];
  if (table !== "attendance_records" && table !== "circles" && !kind) return [];
  const { morning, season } = await getPeople();
  if (!morning.length || !season) return [];
  if (table === "circles") return [morning[0].student_season_enrollments.circles as Row];
  const days = await pastDays(String(season.id));
  if (!kind) return morningAttendance(days, season);
  return morningDocs(kind, days).map((d) => ({ ...d, category: category.slice(3), updated_at: `${days.at(-1)?.day_date}T05:00:00Z` }));
}

/** نقاط أولية للتجربة فقط: ثابتة لكل طالب، حتى تظهر الصدارة والمستويات قبل أن تُمنح أول نقطة */
function sample(id: string) {
  let h = 7;
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) % 100003;
  return 80 + Math.floor((h % 1000) ** 2 / 620);
}

/** رسائل مجد التي يطلبها الاستعلام */
const majdNotes = async (url: URL) =>
  (await readStore(TRIAL_NOTES)).filter((r) => ["id", "student_id", "sender", "is_read_by_admin", "is_read_by_parent"].every((c) => allows(url, c, String(r[c]))));

/** يقبل eq و in فقط، وهي كل ما يستعمله الموقع لهذه الأعمدة */
function allows(url: URL, column: string, value: unknown) {
  const f = url.searchParams.get(column);
  if (!f) return true;
  if (f.startsWith("eq.")) return f.slice(3) === value;
  if (f.startsWith("in.(")) return f.slice(4, -1).split(",").some((v) => v.replace(/"/g, "") === value);
  return true;
}

/* ---------- الكتابة ---------- */
async function write(url: URL, method: string, headers: Headers, body: string): Promise<Response> {
  const table = url.pathname.split("/rest/v1/")[1];
  if (table === "rpc/mark_attendance") {
    const a = JSON.parse(body);
    const id = randomUUID();
    await writeStore(ATT, [
      {
        key: `${a.p_program_day_id}:${a.p_student_id}`,
        value: { id, student_id: a.p_student_id, program_day_id: a.p_program_day_id, status: a.p_status, note: a.p_note ?? null, recorded_at: new Date().toISOString() },
      },
    ]);
    await trialAutoPoints(a.p_program_day_id, a.p_student_id, a.p_status);
    return json(id);
  }
  if (table === "attendance_auto_points_settings" && method === "POST") {
    const sent = [JSON.parse(body)].flat() as Row[];
    await writeStore(AUTO, sent.map((r) => ({ key: String(r.season_id), value: r })));
    return json(undefined);
  }
  if (table === "rpc/next_student_code") return json("0000"); // لا نحجز رقمًا حقيقيًا
  if (table?.startsWith("rpc/")) return json(randomUUID());
  if (!table) return json({ error: "trial", message: "غير متاح في نسخة التجربة" }, 403);

  if (table === "attendance_records" && method === "DELETE") {
    const day = url.searchParams.get("program_day_id")?.slice(3);
    const ids = url.searchParams.get("student_id")?.slice(4, -1).split(",") ?? [];
    if (day && ids.length)
      await writeStore(ATT, ids.map((s) => ({ key: `${day}:${s}`, value: { student_id: s, program_day_id: day, status: null } })));
    if (day && ids.length) await dropStore(PTS, ids.map((s) => autoKey(day, s)));
  }

  if (table === "parent_notes") {
    // محادثة مجد تُحفظ جانبًا، ورسائل غيره لا تتغيّر
    if (method === "POST") {
      const sent = JSON.parse(body || "[]");
      const mine = (Array.isArray(sent) ? sent : [sent]).filter((r: Row) => r.student_id === MAJD);
      if (mine.length)
        await writeStore(TRIAL_NOTES, mine.map((r: Row) => ({ id: randomUUID(), sender_profile_id: null, is_read_by_admin: false, is_read_by_parent: false, created_at: new Date().toISOString(), ...r })).map((value: Row & { id: string }) => ({ key: value.id, value })));
    } else {
      const hit = await majdNotes(url);
      if (hit.length && method === "PATCH") await writeStore(TRIAL_NOTES, hit.map((r) => ({ key: String(r.id), value: { ...r, ...JSON.parse(body) } })));
      if (hit.length && method === "DELETE") await store(`?category=eq.${encodeURIComponent(TRIAL_NOTES)}&key=in.(${hit.map((r) => r.id).join(",")})`, { method: "DELETE" });
    }
  }

  if (table === "news_posts") {
    const now = new Date().toISOString();
    if (method === "POST") {
      const rows = ([JSON.parse(body)].flat() as Row[]).map((r) => ({ id: randomUUID(), published_at: now, created_at: now, is_published: true, ...r }));
      await writeStore(NEWS, rows.map((r) => ({ key: r.id, value: r })));
      return json(undefined);
    }
    const id = url.searchParams.get("id")?.match(/^eq\.([0-9a-f-]{36})$/)?.[1];
    if (!id) return json(undefined);
    const old = (await readStore(NEWS)).find((r) => r.id === id) ?? (await raw(`news_posts?id=eq.${id}&select=*`))[0];
    if (old) await writeStore(NEWS, [{ key: id, value: method === "DELETE" ? { id, gone: true } : { ...old, ...JSON.parse(body) } }]);
    return json(undefined);
  }

  const single = headers.get("Accept")?.includes("vnd.pgrst.object");
  const back = headers.get("Prefer")?.includes("return=representation");
  let rows: Row[] = [];
  if (method === "POST") {
    const sent = body ? JSON.parse(body) : [];
    rows = (Array.isArray(sent) ? sent : [sent]).map((r: Row) => ({ id: randomUUID(), created_at: new Date().toISOString(), ...r }));
    if (table === "point_transactions") await writeStore(PTS, rows.map((r) => ({ key: String(r.id), value: r })));
  } else if (table === "point_transactions" && method === "DELETE") {
    rows = (await readStore(PTS)).filter((r) => allows(url, "id", r.id));
    if (rows.length) await store(`?category=eq.${encodeURIComponent(PTS)}&key=in.(${rows.map((r) => r.id).join(",")})`, { method: "DELETE" });
  } else if (back) {
    // نعيد الصفوف التي كانت ستتأثر، كما يفعل الخادم
    const h = new Headers(headers);
    h.delete("Prefer");
    h.delete("Content-Type");
    h.set("Accept", "application/json");
    const current = await fetch(url, { headers: h }).then((r) => (r.ok ? r.json() : []));
    const patch = method === "PATCH" && body ? JSON.parse(body) : {};
    rows = (current as Row[]).map((r) => ({ ...r, ...patch }));
  }
  if (!back) return json(undefined);
  return json(single ? (rows[0] ?? {}) : rows);
}

/* ---------- القراءة ---------- */
async function overlay(url: URL, res: Response, accept = ""): Promise<Response> {
  const table = url.pathname.split("/rest/v1/")[1];
  const enrolled = table === "student_season_enrollments";
  const people = table === "students" || enrolled;
  const who = people || table === "rpc/public_leaderboard" ? await getPeople() : null;
  const majd = who?.majd;
  const docs = table === "app_settings" || table === "circles";
  const extras = (docs ? (await morningRows(table, url)).map((r) => asked(r, url)) : people ? [majd, ...who!.morning].map((p) => p && majdFor(p, table, url)) : []).filter((r) => r !== null && r !== undefined);
  if (extras.length && accept.includes("pgrst.object") && res.status === 406) res = json(extras[0]);
  else if (!res.ok) return res;
  else if (extras.length) {
    const list = await res.json();
    // ما كتبه المجرّب يغلب المثال
    const add = Array.isArray(list) && docs ? extras.filter((x) => !("key" in x ? list.some((r: Row) => r.key === x.key) : list.length && url.searchParams.has("key"))) : extras;
    res = json(Array.isArray(list) ? add.reduce((l: Row[], x) => insertMajd(l, x, url), list) : list, 200, { "Content-Range": res.headers.get("Content-Range") ?? "" });
  }
  if (table === "parent_notes") {
    const rows = await res.json();
    const mine = Array.isArray(rows) ? await majdNotes(url) : [];
    const desc = url.searchParams.get("order")?.includes(".desc");
    const out = [...(Array.isArray(rows) ? rows : []), ...mine.map((r) => ({ ...r, students: { full_name: "مجد" } }))] as Row[];
    if (mine.length) out.sort((a, b) => (String(a.created_at ?? "").localeCompare(String(b.created_at ?? "")) || Number(a.seq ?? 0) - Number(b.seq ?? 0)) * (desc ? -1 : 1));
    const limit = Number(url.searchParams.get("limit") ?? 0);
    return json(Array.isArray(rows) ? (limit ? out.slice(0, limit) : out) : rows, 200, { "Content-Range": res.headers.get("Content-Range") ?? "" });
  }
  if (table === "news_posts") {
    const [rows, mine] = [(await res.json()) as Row[], await readStore(NEWS)];
    if (!Array.isArray(rows) || !mine.length) return json(rows);
    const over = new Set(mine.map((r) => r.id));
    // استعلام خبر واحد قد لا يطلب معرّفه
    const one = url.searchParams.get("id")?.slice(3);
    const add = mine.filter((r) => !r.gone && allows(url, "id", r.id) && allows(url, "is_published", String(r.is_published)));
    const out = [...rows.filter((r) => !over.has(r.id ?? one)), ...add].sort((a, b) => String(b.published_at ?? "").localeCompare(String(a.published_at ?? "")));
    return json(out.slice(0, Number(url.searchParams.get("limit") ?? 1000)));
  }
  if (table === "attendance_auto_points_settings") {
    const mine = (await readStore(AUTO)).find((r) => allows(url, "season_id", r.season_id));
    return mine ? json(accept.includes("pgrst.object") ? mine : [mine]) : res;
  }
  if (!["student_season_enrollments", "attendance_records", "point_transactions", "rpc/public_leaderboard"].includes(table)) return res;
  const data = await res.json();
  const keep = { "Content-Range": res.headers.get("Content-Range") ?? "" };

  if (table === "attendance_records") {
    const rows = data as Row[];
    if (!Array.isArray(rows)) return json(data, 200, keep);
    const stored = await readStore(ATT);
    const marked = new Set(stored.map((r) => `${r.program_day_id}:${r.student_id}`));
    const mine = [...stored, ...(await morningRows(table, url)).filter((r) => !marked.has(String(r.id)) && allows(url, "season_id", r.season_id))].filter((r) => allows(url, "student_id", r.student_id) && allows(url, "program_day_id", r.program_day_id));
    const select = url.searchParams.get("select") ?? "*";
    // استعلام لا يذكر اليوم والطالب لا يمكن تركيب التجربة عليه
    if (!mine.length || (select !== "*" && !(select.includes("student_id") || url.searchParams.get("student_id")?.startsWith("eq."))) ) return json(rows, 200, keep);
    const key = (r: Row) => `${r.program_day_id ?? url.searchParams.get("program_day_id")?.slice(3)}:${r.student_id ?? url.searchParams.get("student_id")?.slice(3)}`;
    const over = new Map(mine.map((r) => [key(r), r]));
    const out = rows.filter((r) => !over.has(key(r)));
    for (const r of over.values()) if (r.status && allows(url, "status", r.status)) out.push(r);
    return json(out, 200, keep);
  }

  const added = await readStore(PTS);
  if (table === "point_transactions") {
    if (!Array.isArray(data)) return json(data, 200, keep);
    const mine = added.filter((r) => ["student_id", "source", "id"].every((c) => allows(url, c, r[c])));
    return json([...mine, ...data].sort((a, b) => String(b.created_at ?? "").localeCompare(String(a.created_at ?? ""))), 200, keep);
  }
  const sum = new Map<string, number>();
  for (const r of added) sum.set(String(r.student_id), (sum.get(String(r.student_id)) ?? 0) + Number(r.points));
  const total = (id: string, real: number) => (real || sample(id)) + (sum.get(id) ?? 0);

  if (table === "rpc/public_leaderboard") {
    const d = data as { students?: Row[]; circles?: Row[] };
    if (majd && d.students)
      d.students.push({ id: MAJD, full_name: "مجد", code: "999", circle_name: (majd.student_season_enrollments.circles as Row | null)?.name ?? null, points: 0, attendance_rate: 0, achievements_count: 0, badges: [] });
    for (const s of d.students ?? []) s.points = total(String(s.id), Number(s.points));
    for (const c of d.circles ?? [])
      c.total_points = (d.students ?? []).filter((s) => s.circle_name === c.name).reduce((a, s) => a + Number(s.points), 0);
    return json(d);
  }
  for (const r of (Array.isArray(data) ? data : [data]) as Row[]) {
    const joined = r?.students as Row | undefined;
    const id = r?.student_id ?? joined?.id ?? (url.searchParams.get("student_id")?.startsWith("eq.") ? url.searchParams.get("student_id")!.slice(3) : null);
    if (r && "total_points" in r && id) r.total_points = total(String(id), Number(r.total_points));
  }
  return json(data, 200, keep);
}

/** يُمرَّر لعملاء Supabase في الخادم. خارج التجربة هو fetch نفسه. */
export const trialFetch: typeof fetch = async (input, init) => {
  if (!isTrial()) return fetch(input, init);
  const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url);
  const method = (init?.method ?? "GET").toUpperCase();
  const body = typeof init?.body === "string" ? init.body : "";

  // كلمة المرور حقيقية ومشتركة مع الموقع الحالي، فلا تُغيَّر من التجربة
  if (method === "PUT" && url.pathname === "/auth/v1/user") return json({ msg: "تغيير كلمة المرور متوقف في التجربة", code: 403 }, 403);
  if (url.pathname.startsWith("/auth/v1/") && (method === "GET" || !url.pathname.startsWith("/auth/v1/admin/"))) return fetch(input, init);
  if (method === "HEAD") return fetch(input, init);
  if (method === "GET" || READ_RPC.test(url.pathname)) return overlay(url, await fetch(input, init), new Headers(init?.headers).get("Accept") ?? "");
  if (url.pathname.endsWith("/rest/v1/app_settings") && onlyTrialDocs(url, method, body)) return fetch(input, init);
  return write(url, method, new Headers(init?.headers), body);
};

function onlyTrialDocs(url: URL, method: string, body: string) {
  if (method === "DELETE") return url.searchParams.get("category")?.startsWith(`eq.${TRIAL_PREFIX}`) ?? false;
  if (method !== "POST" || !body) return false;
  const sent = JSON.parse(body);
  return (Array.isArray(sent) ? sent : [sent]).every((r) => String(r.category).startsWith(TRIAL_PREFIX));
}
