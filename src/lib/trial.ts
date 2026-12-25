import "server-only";
import { randomUUID } from "node:crypto";

/**
 * وضع التجربة: روابط المعاينة تعمل على قاعدة البيانات الحقيقية نفسها، فنمنع منها أي تعديل
 * على بيانات الطلاب وأي رسالة أو إشعار للأهل. الضغط يعمل والشاشة تتغير، لكن لا يُحفظ شيء.
 * بيانات المزايا الجديدة وحدها (التسميع والاختبار والتسجيل) تُحفظ في مكان منفصل اسمه trial:
 * ويُطفأ تلقائيًا في الموقع الرسمي.
 */
export const isTrial = () => process.env.VERCEL_ENV === "preview" || process.env.SITE_TRIAL === "1";

export const TRIAL_PREFIX = "trial:";

const READ_RPC = /\/rpc\/(public_|is_staff|is_admin|next_student_code)/;

/** يُمرَّر لعملاء Supabase في الخادم: يقرأ فعلًا ويحاكي الكتابة. */
export const trialFetch: typeof fetch = async (input, init) => {
  if (!isTrial()) return fetch(input, init);
  const href = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
  const url = new URL(href);
  const method = (init?.method ?? "GET").toUpperCase();
  const headers = new Headers(init?.headers);
  const body = typeof init?.body === "string" ? init.body : "";

  if (method === "GET" || method === "HEAD") return fetch(input, init);
  if (url.pathname.startsWith("/auth/v1/") && !url.pathname.startsWith("/auth/v1/admin/")) return fetch(input, init);
  if (READ_RPC.test(url.pathname)) return fetch(input, init);
  if (url.pathname.endsWith("/rest/v1/app_settings") && onlyTrialDocs(url, method, body)) return fetch(input, init);

  const json = (value: unknown, status = 200) =>
    new Response(value === undefined ? null : JSON.stringify(value), {
      status: value === undefined ? 204 : status,
      headers: { "Content-Type": "application/json" },
    });

  if (url.pathname.includes("/rpc/")) return json(randomUUID());
  if (!url.pathname.startsWith("/rest/v1/")) return json({ error: "trial", message: "غير متاح في نسخة التجربة" }, 403);
  if (!headers.get("Prefer")?.includes("return=representation")) return json(undefined);

  let rows: Record<string, unknown>[];
  if (method === "POST") {
    const sent = body ? JSON.parse(body) : [];
    rows = (Array.isArray(sent) ? sent : [sent]).map((r) => ({ id: randomUUID(), created_at: new Date().toISOString(), ...r }));
  } else {
    // نعيد الصفوف التي كانت ستتأثر، كما يفعل الخادم
    headers.delete("Prefer");
    headers.set("Accept", "application/json");
    const current = await fetch(url, { headers }).then((r) => (r.ok ? r.json() : []));
    const patch = method === "PATCH" && body ? JSON.parse(body) : {};
    rows = (current as Record<string, unknown>[]).map((r) => ({ ...r, ...patch }));
  }
  const single = new Headers(init?.headers).get("Accept")?.includes("vnd.pgrst.object");
  return json(single ? (rows[0] ?? {}) : rows);
};

function onlyTrialDocs(url: URL, method: string, body: string) {
  if (method === "DELETE") return url.searchParams.get("category")?.startsWith(`eq.${TRIAL_PREFIX}`) ?? false;
  if (method !== "POST" || !body) return false;
  const sent = JSON.parse(body);
  return (Array.isArray(sent) ? sent : [sent]).every((r) => String(r.category).startsWith(TRIAL_PREFIX));
}
