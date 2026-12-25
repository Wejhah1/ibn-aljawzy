import "server-only";
import { cache } from "react";
import { randomUUID } from "node:crypto";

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
  const res = await store(`?category=eq.${encodeURIComponent(category)}&select=value&order=updated_at.desc&limit=1000`);
  return res.ok ? ((await res.json()) as { value: Row }[]).map((r) => r.value) : [];
});
const writeStore = (category: string, rows: { key: string; value: Row }[]) =>
  store("?on_conflict=category,key", {
    method: "POST",
    headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
    body: JSON.stringify(rows.map((r) => ({ category, ...r, updated_at: new Date().toISOString() }))),
  });

/** نقاط أولية للتجربة فقط: ثابتة لكل طالب، حتى تظهر الصدارة والمستويات قبل أن تُمنح أول نقطة */
function sample(id: string) {
  let h = 7;
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) % 100003;
  return 80 + Math.floor((h % 1000) ** 2 / 620);
}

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
    return json(id);
  }
  if (table === "rpc/next_student_code") return json("0000"); // لا نحجز رقمًا حقيقيًا
  if (table?.startsWith("rpc/")) return json(randomUUID());
  if (!table) return json({ error: "trial", message: "غير متاح في نسخة التجربة" }, 403);

  if (table === "attendance_records" && method === "DELETE") {
    const day = url.searchParams.get("program_day_id")?.slice(3);
    const ids = url.searchParams.get("student_id")?.slice(4, -1).split(",") ?? [];
    if (day && ids.length)
      await writeStore(ATT, ids.map((s) => ({ key: `${day}:${s}`, value: { student_id: s, program_day_id: day, status: null } })));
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
async function overlay(url: URL, res: Response): Promise<Response> {
  if (!res.ok) return res;
  const table = url.pathname.split("/rest/v1/")[1];
  if (!["student_season_enrollments", "attendance_records", "point_transactions", "rpc/public_leaderboard"].includes(table)) return res;
  const data = await res.json();
  const keep = { "Content-Range": res.headers.get("Content-Range") ?? "" };

  if (table === "attendance_records") {
    const rows = data as Row[];
    if (!Array.isArray(rows)) return json(data, 200, keep);
    const mine = (await readStore(ATT)).filter((r) => allows(url, "student_id", r.student_id) && allows(url, "program_day_id", r.program_day_id));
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
  if (method === "GET" || READ_RPC.test(url.pathname)) return overlay(url, await fetch(input, init));
  if (url.pathname.endsWith("/rest/v1/app_settings") && onlyTrialDocs(url, method, body)) return fetch(input, init);
  return write(url, method, new Headers(init?.headers), body);
};

function onlyTrialDocs(url: URL, method: string, body: string) {
  if (method === "DELETE") return url.searchParams.get("category")?.startsWith(`eq.${TRIAL_PREFIX}`) ?? false;
  if (method !== "POST" || !body) return false;
  const sent = JSON.parse(body);
  return (Array.isArray(sent) ? sent : [sent]).every((r) => String(r.category).startsWith(TRIAL_PREFIX));
}
