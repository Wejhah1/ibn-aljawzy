import "server-only";
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { getDoc, putDoc } from "@/lib/docs";
import { isTrial } from "@/lib/trial";
import { toInternationalPhone } from "@/lib/whatsapp";
import { lastVia, listWaNotes, markFailed, recordSent, saveIncoming, windowEnds, type Incoming } from "@/lib/whatsapp-inbox";

/**
 * واتساب الرسمي في نسخة التجربة، من رقم Meta التجريبي. لا تأخذ دوال الإرسال رقمًا:
 * المستلم دائمًا هو جوال التجربة المحفوظ، فلا يمكن أن تصل رسالة إلى ولي أمر حقيقي.
 */
export type TemplateName = "absence" | "weekly_report" | "monthly_report" | "test_result" | "registration_accepted" | "admin_report";
interface Saved {
  phone: string;
  /** مشفّر بمفتاح الخادم */
  token?: string;
  phoneId?: string;
  wabaId?: string;
  number?: string;
  /** وقت انتهاء الرمز بالثواني، أو 0 إن كان دائمًا */
  exp?: number;
}
export interface SendResult {
  error?: string;
  note?: string;
}
type Json = Record<string, unknown>;
const API = process.env.WHATSAPP_API_BASE || "https://graph.facebook.com/v26.0";

const secret = () => createHash("sha256").update(`wa:${process.env.SUPABASE_SERVICE_ROLE_KEY}`).digest();
export function seal(text: string) {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", secret(), iv);
  const body = Buffer.concat([c.update(text, "utf8"), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), body]).toString("base64");
}
export function open(sealed: string) {
  const b = Buffer.from(sealed, "base64");
  const d = createDecipheriv("aes-256-gcm", secret(), b.subarray(0, 12));
  d.setAuthTag(b.subarray(12, 28));
  return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString("utf8");
}

class WaError extends Error {}
async function call(token: string, path: string, body?: Json | FormData): Promise<Json> {
  const form = body instanceof FormData;
  const res = await fetch(`${API}/${path}`, {
    method: body ? "POST" : "GET",
    cache: "no-store",
    signal: AbortSignal.timeout(20000),
    headers: { Authorization: `Bearer ${token}`, ...(body && !form ? { "Content-Type": "application/json" } : {}) },
    body: body ? (form ? body : JSON.stringify(body)) : undefined,
  }).catch(() => {
    throw new WaError("تعذّر الاتصال بواتساب، جرّب مرة أخرى");
  });
  const j = (await res.json().catch(() => ({}))) as Json;
  if (!res.ok) {
    const e = (j.error ?? {}) as { code?: number; message?: string; error_user_msg?: string };
    if (e.code === 190) throw new WaError("انتهى رمز الربط، الصق رمزًا جديدًا");
    if (e.code === 131030) throw new WaError("هذا الجوال غير مضاف في قائمة المستلمين عند Meta");
    throw new WaError(e.error_user_msg ?? e.message ?? `خطأ ${res.status}`);
  }
  return j;
}

const load = () => getDoc<Saved>(createAdminClient(), "whatsapp", "main");
export const trialPhone = async () => (await load())?.phone ?? null;

export interface WaState {
  phone: string | null;
  number: string | null;
  /** يعمل الرمز الآن */
  live: boolean;
  problem?: string;
  /** وقت انتهاء الرمز بالثواني، 0 لا ينتهي */
  exp: number;
  /** حالة كل نص عند Meta */
  templates: Record<string, string>;
}
type Template = { name: string; language: string; status: string; components: { type: string; text?: string }[] };
async function templates(s: Saved, token: string) {
  const j = await call(token, `${s.wabaId}/message_templates?fields=name,language,status,components&limit=100`);
  return (j.data as Template[]).filter((t) => t.language === "ar");
}

export async function getWaState(): Promise<WaState> {
  const s = isTrial() ? await load() : null;
  const base = { phone: s?.phone ?? null, number: s?.number ?? null, exp: s?.exp ?? 0, live: false, templates: {} };
  if (!s?.token || !s.wabaId) return base;
  try {
    const list = await templates(s, open(s.token));
    return { ...base, live: true, templates: Object.fromEntries(list.map((t) => [t.name, t.status])) };
  } catch (e) {
    return { ...base, problem: e instanceof WaError ? e.message : "تعذّر قراءة الرمز المحفوظ، الصقه من جديد" };
  }
}

/** يحفظ جوال التجربة، ويكتشف رقم المرسل وحسابه من الرمز نفسه */
export async function saveWa(phone: string, token: string): Promise<void> {
  const old = await load();
  const next: Saved = { ...old, phone };
  if (token) {
    const info = (await call(token, `debug_token?input_token=${encodeURIComponent(token)}`)).data as { is_valid?: boolean; expires_at?: number; granular_scopes?: { scope: string; target_ids?: string[] }[] };
    if (!info?.is_valid) throw new WaError("الرمز غير صالح");
    const scope = info.granular_scopes?.find((g) => g.scope === "whatsapp_business_messaging");
    if (!scope) throw new WaError("الرمز لا يملك صلاحية إرسال رسائل واتساب");
    // الرمز الدائم قد لا يذكر الحساب، فنبقى على المحفوظ
    const wabaId = scope.target_ids?.[0] ?? old?.wabaId;
    if (!wabaId) throw new WaError("لم نجد حساب واتساب في هذا الرمز. اربط بالرمز المؤقت أولًا");
    const n = ((await call(token, `${wabaId}/phone_numbers?fields=id,display_phone_number`)).data as { id: string; display_phone_number: string }[])[0];
    if (!n) throw new WaError("لا يوجد رقم مرسل في حساب واتساب");
    Object.assign(next, { token: seal(token), wabaId, phoneId: n.id, number: n.display_phone_number, exp: info.expires_at ?? 0 });
  }
  await putDoc(createAdminClient(), "whatsapp", "main", next);
}

const wamid = (sent: Json) => (sent.messages as { id?: string }[] | undefined)?.[0]?.id;
/** الإرسال تمّ، فتعذّر حفظ نسخته لا يصح أن يظهر فشلًا فيُرسل مرتين */
async function keep(sent: Json, message: string, by: string | null = null) {
  const id = wamid(sent);
  if (id) await recordSent(id, message, by).catch((e) => console.error("حفظ رسالة واتساب:", e));
}

/**
 * ردّ الإدارة على ولي أمر مجد. sent=false تعني أن الرد مكانه البوابة: لأنها اختيرت، أو لأن آخر رسالة منه
 * جاءت منها (via غير محددة)، أو لأن مهلة 24 ساعة انتهت.
 */
export async function replyToMajd(message: string, by: string | null, via?: "wa" | "portal"): Promise<{ sent: boolean; error?: string }> {
  if (!isTrial() || via === "portal") return { sent: false };
  try {
    const [s, notes] = await Promise.all([load(), listWaNotes()]);
    if (!s?.token || !s.phoneId || windowEnds(notes) <= Date.now() || (via ?? lastVia(notes)) !== "wa") return { sent: false };
    if (message.length > 4000) return { sent: false, error: "الرسالة طويلة، قسّمها" };
    const done = await call(open(s.token), `${s.phoneId}/messages`, { messaging_product: "whatsapp", to: toInternationalPhone(s.phone), type: "text", text: { body: message } });
    await keep(done, message, by);
    return { sent: true };
  } catch (e) {
    console.error("ردّ واتساب:", e instanceof Error ? e.message : "خطأ");
    return { sent: false, error: e instanceof WaError ? e.message : "تعذّر الإرسال، جرّب مرة أخرى" };
  }
}

const LOGIN_CODE = "login_code";
/**
 * يتأكد أن الرمز سيصل قبل أن نولّده، ويعيد دالة الإرسال. لا تُحفظ نسخة منه في المحادثة.
 * نص الرمز عند Meta ثابت الصياغة، وإلى أن يُعتمد نرسله رسالة عادية خلال مهلة 24 ساعة.
 */
export async function prepareCode(phone: string): Promise<{ send?: (code: string) => Promise<string | undefined>; error?: string }> {
  if (!isTrial()) return { error: "غير متاح" };
  const s = await load();
  if (!s?.token || !s.phoneId || !s.wabaId) return { error: "واتساب غير مربوط بعد" };
  if (toInternationalPhone(phone) !== toInternationalPhone(s.phone)) return { error: "في نسخة التجربة لا يصل الرمز إلا إلى جوال التجربة" };
  try {
    const token = open(s.token);
    const approved = (await templates(s, token)).some((t) => t.name === LOGIN_CODE && t.status === "APPROVED");
    if (!approved && windowEnds(await listWaNotes()) <= Date.now()) return { error: `أرسل أي رسالة في واتساب إلى الرقم التجريبي \u2066${s.number ?? ""}\u2069، ثم اطلب الرمز` };
    return {
      send: async (code) => {
        const one = [{ type: "text", text: code }];
        const body = approved
          ? { type: "template", template: { name: LOGIN_CODE, language: { code: "ar" }, components: [{ type: "body", parameters: one }, { type: "button", sub_type: "url", index: "0", parameters: one }] } }
          : { type: "text", text: { body: `*${code}*\nهذا رمزك في مجمع الطرباق القرآني، وهو صالح عشر دقائق. لا تعطه أحدًا.` } };
        try {
          await call(token, `${s.phoneId}/messages`, { messaging_product: "whatsapp", to: toInternationalPhone(s.phone), ...body });
        } catch (e) {
          return e instanceof WaError ? e.message : "تعذّر إرسال الرمز، جرّب مرة أخرى";
        }
      },
    };
  } catch (e) {
    return { error: e instanceof WaError ? e.message : "تعذّر إرسال الرمز، جرّب مرة أخرى" };
  }
}

/** يقبل رسائل جوال التجربة وحده إلى الرقم المربوط، ويتجاهل ما سواها */
export async function receiveFromMeta(body: unknown) {
  const s = await load();
  if (!s?.phoneId) return;
  const me = toInternationalPhone(s.phone);
  const entries = ((body as { entry?: { changes?: { value?: Json }[] }[] }).entry ?? []).flatMap((e) => e.changes ?? []);
  for (const { value } of entries) {
    if ((value?.metadata as { phone_number_id?: string } | undefined)?.phone_number_id !== s.phoneId) continue;
    for (const m of (value?.messages ?? []) as Incoming[]) if (m.from === me) await saveIncoming(m);
    for (const st of (value?.statuses ?? []) as { id: string; status: string }[]) if (st.status === "failed") await markFailed(st.id);
  }
}

export async function fetchMedia(id: string, range: string | null) {
  const s = await load();
  if (!s?.token) return null;
  const token = open(s.token);
  const { url } = await call(token, encodeURIComponent(id));
  return fetch(String(url), { cache: "no-store", headers: { Authorization: `Bearer ${token}`, ...(range ? { Range: range } : {}) } });
}

/** يرسل رسالة من رسائل المجمع إلى جوال التجربة وحده */
export async function sendToMajd(name: TemplateName, vars: Record<string, string>, image?: Blob): Promise<SendResult> {
  if (!isTrial()) return { error: "متاح في نسخة التجربة فقط" };
  try {
    const s = await load();
    if (!s?.token || !s.phoneId || !s.wabaId) return { error: "واتساب غير مربوط بعد" };
    const token = open(s.token);
    const [list, media] = await Promise.all([
      templates(s, token),
      image
        ? (() => {
            const f = new FormData();
            f.append("messaging_product", "whatsapp");
            f.append("file", image, "report.png");
            return call(token, `${s.phoneId}/media`, f);
          })()
        : null,
    ]);
    const t = list.find((x) => x.name === name);
    if (!t) return { error: "هذا النص غير موجود عند Meta" };
    const head = { messaging_product: "whatsapp", to: toInternationalPhone(s.phone) };
    const text = (t.components.find((c) => c.type === "BODY")?.text ?? "").replace(/\{\{(\w+)\}\}/g, (m, k: string) => vars[k] ?? m);
    if (t.status === "APPROVED") {
      const components: Json[] = [{ type: "body", parameters: Object.entries(vars).map(([parameter_name, text]) => ({ type: "text", parameter_name, text })) }];
      if (media) components.unshift({ type: "header", parameters: [{ type: "image", image: { id: media.id } }] });
      const done = await call(token, `${s.phoneId}/messages`, { ...head, type: "template", template: { name, language: { code: "ar" }, components } });
      await keep(done, text);
      return {};
    }
    // لم يُعتمد النص بعد: رسالة عادية، يسلّمها واتساب إن راسل الأب الرقم خلال 24 ساعة
    const done = await call(token, `${s.phoneId}/messages`, media ? { ...head, type: "image", image: { id: media.id, caption: text } } : { ...head, type: "text", text: { body: text } });
    await keep(done, text);
    return { note: "Meta لم تعتمد هذا النص بعد، فتصلك الرسالة فقط إن راسلت الرقم التجريبي خلال آخر 24 ساعة." };
  } catch (e) {
    console.error("واتساب التجربة:", e instanceof Error ? e.message : "خطأ");
    return { error: e instanceof WaError ? e.message : "تعذّر الإرسال، جرّب مرة أخرى" };
  }
}
