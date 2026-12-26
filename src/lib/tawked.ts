import "server-only";
import { randomUUID } from "node:crypto";

/**
 * رمز التحقق برسالة نصية عن طريق توكيد (docs.tawked.com). هم يولّدون الرمز
 * ويتحققون منه، ولا نحفظ إلا معرّف العملية.
 */
const API = process.env.TAWKED_API_BASE || "https://tawked.com/v1";
export const isTawkedKey = (key: string) => /^tk_(live|test)_/.test(key);

const WHY: Record<string, string> = {
  unauthorized: "مفتاح توكيد غير صحيح أو أُوقف",
  key_expired: "انتهت مدة مفتاح توكيد",
  insufficient_scope: "مفتاح توكيد لا يسمح بالإرسال والتحقق",
  ip_not_allowed: "مفتاح توكيد مقيّد بعناوين محددة",
  account_not_active: "توكيد لم يعتمد التطبيق بعد",
  application_paused: "أوقف توكيد التطبيق مؤقتًا، شغّله من لوحتهم",
  insufficient_credits: "انتهى رصيد الرسائل النصية",
  spend_cap_reached: "وصل الإرسال إلى الحد اليومي",
  sandbox_quota_exceeded: "انتهت رسائل المفتاح التجريبي العشر",
  sandbox_unverified_destination: "المفتاح التجريبي لا يرسل إلا إلى الجوال المسجّل في توكيد",
  invalid_destination: "رقم الجوال غير صحيح",
  rate_limited: "أرسلنا رموزًا كثيرة إلى هذا الجوال، جرّب بعد ساعة",
};

interface Answer {
  status: number;
  body: { error?: string; id?: string; expires_at?: string; verified?: boolean; status?: string };
}
async function call(key: string, path: string, body: object, once?: string): Promise<Answer> {
  const res = await fetch(`${API}/${path}`, {
    method: "POST",
    cache: "no-store",
    signal: AbortSignal.timeout(12000),
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}`, ...(once && { "Idempotency-Key": once }) },
    body: JSON.stringify(body),
  });
  const answer = { status: res.status, body: ((await res.json().catch(() => null)) ?? {}) as Answer["body"] };
  if (!res.ok && answer.body.error !== "not_found") console.error("توكيد:", path, res.status, answer.body.error ?? "");
  return answer;
}

/** يسأل عن عملية غير موجودة: «غير موجودة» تعني أن المفتاح سليم، ولا يُرسل شيء */
export async function tawkedProblem(key: string): Promise<{ code?: string; text?: string }> {
  const { status, body } = await call(key, "verify/check", { id: "00000000-0000-4000-8000-000000000000", code: "000000" });
  if (status === 404 || status === 200) return {};
  return { code: body.error, text: WHY[body.error ?? ""] ?? "تعذّر الاتصال بتوكيد، جرّب مرة أخرى" };
}

export async function startTawked(key: string, phone: string): Promise<{ id?: string; exp?: number; error?: string }> {
  const once = randomUUID();
  const send = () => call(key, "verify/start", { to: `+${phone}`, channel: "sms", lang: "ar" }, once);
  // المفتاح نفسه في الإعادة يمنع رسالة ثانية إن كانت الأولى قد أُرسلت
  const { status, body } = await send().catch(send);
  if (status === 201 && body.id) return { id: body.id, exp: Date.parse(body.expires_at ?? "") || Date.now() + 5 * 60_000 };
  return { error: WHY[body.error ?? ""] ?? "تعذّر إرسال الرمز، جرّب مرة أخرى" };
}

/** over: لا فائدة من محاولة أخرى بهذا الرمز */
export async function checkTawked(key: string, id: string, code: string): Promise<{ ok: boolean; over?: boolean }> {
  const { status, body } = await call(key, "verify/check", { id, code });
  if (status === 200) return { ok: body.verified === true, over: body.verified !== true && body.status !== "invalid_code" };
  if (status === 404) return { ok: false, over: true };
  throw new Error(`توكيد ${status}`);
}
