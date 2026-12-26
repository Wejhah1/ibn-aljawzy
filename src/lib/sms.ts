import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { getDoc, putDoc } from "@/lib/docs";
import { isTrial } from "@/lib/trial";
import { open, seal, trialPhone } from "@/lib/whatsapp-trial";
import { toInternationalPhone } from "@/lib/whatsapp";
import { checkTawked, isTawkedKey, startTawked, tawkedProblem } from "@/lib/tawked";

/**
 * رمز التحقق برسالة نصية، عن طريق توكيد أو Authentica (docs.authentica.sa) حسب المفتاح
 * المحفوظ. في نسخة التجربة لا يُرسل إلا إلى جوال التجربة المحفوظ.
 */
const API = process.env.AUTHENTICA_API_BASE || "https://api.authentica.sa/api/v2";
const load = () => getDoc<{ key: string }>(createAdminClient(), "whatsapp", "sms");

class SmsError extends Error {}
async function call(key: string, path: string, body?: object) {
  const res = await fetch(`${API}/${path}`, {
    method: body ? "POST" : "GET",
    cache: "no-store",
    signal: AbortSignal.timeout(20000),
    headers: { Accept: "application/json", "X-Authorization": key, ...(body ? { "Content-Type": "application/json" } : {}) },
    body: body && JSON.stringify(body),
  });
  const j = (await res.json().catch(() => null)) as { success?: boolean; data?: { balance?: number } } | null;
  if (res.status === 401) throw new SmsError("مفتاح Authentica غير صحيح أو أُوقف");
  if (res.status === 429) throw new SmsError("طلبات كثيرة الآن، انتظر دقيقة ثم جرّب");
  if (!res.ok || !j?.success) {
    // نص الخطأ عندهم قد يحمل رقم الجوال، فلا نسجّله
    console.error("Authentica:", path, res.status);
    throw new SmsError("تعذّر إرسال الرسالة النصية، جرّب مرة أخرى");
  }
  return j;
}

export interface SmsState {
  connected: boolean;
  by?: string;
  balance?: number;
  problem?: string;
}
export async function getSmsState(): Promise<SmsState> {
  const s = isTrial() ? await load() : null;
  if (!s) return { connected: false };
  let by = "مزوّد الرسائل";
  try {
    const key = open(s.key);
    by = isTawkedKey(key) ? "توكيد" : "Authentica";
    if (isTawkedKey(key)) return { connected: true, by, problem: (await tawkedProblem(key)).text };
    return { connected: true, by, balance: (await call(key, "balance")).data?.balance };
  } catch (e) {
    return { connected: true, by, problem: e instanceof SmsError ? e.message : `تعذّر الاتصال: ${by}` };
  }
}

/** يتأكد من المفتاح دون أن يرسل شيئًا */
export async function saveSmsKey(key: string) {
  if (isTawkedKey(key)) {
    const p = await tawkedProblem(key).catch(() => ({ code: "", text: "تعذّر الاتصال بتوكيد، جرّب مرة أخرى" }));
    // مفتاح صحيح ينتظر اعتماد التطبيق يُحفظ، وتبقى الصفحة تذكّر بالسبب
    if (p.text && p.code !== "account_not_active") throw new Error(p.text);
  } else await call(key, "balance").catch((e) => {
    throw e instanceof SmsError && e.message.includes("مفتاح") ? new Error("هذا ليس مفتاحًا صحيحًا. مفتاح توكيد يبدأ بـ tk_") : new Error("تعذّر الاتصال بـ Authentica، جرّب مرة أخرى");
  });
  await putDoc(createAdminClient(), "whatsapp", "sms", { key: seal(key) });
}

/** قوالبهم العربية التي تذكر اسم التطبيق كما سُمّي عندهم. القالب الافتراضي إنجليزي. */
const TEMPLATE = { login: 5, join: 9 };

/** يتحقق من رمز ولّده المزوّد */
export async function checkSms(id: string, code: string) {
  const s = await load();
  if (!s) throw new Error("الرسائل النصية غير مربوطة");
  return checkTawked(open(s.key), id, code);
}

/** null إن لم تُربط الرسائل النصية بعد. send ترسل رمزنا، و start يولّد فيها المزوّد رمزه. */
export async function prepareSms(
  purpose: keyof typeof TEMPLATE,
  phone: string,
): Promise<{ send?: (code: string) => Promise<string | undefined>; start?: () => ReturnType<typeof startTawked>; error?: string } | null> {
  if (!isTrial()) return null;
  const s = await load();
  if (!s) return null;
  const to = await trialPhone();
  if (!to || toInternationalPhone(phone) !== toInternationalPhone(to)) return { error: "في نسخة التجربة لا يصل الرمز إلا إلى جوال التجربة" };
  const key = open(s.key);
  if (isTawkedKey(key)) return { start: () => startTawked(key, toInternationalPhone(to)) };
  return {
    send: async (otp) => {
      try {
        await call(key, "send-otp", { method: "sms", phone: `+${toInternationalPhone(to)}`, template_id: TEMPLATE[purpose], otp });
      } catch (e) {
        // انتهت المهلة ولا نعلم هل أُرسلت، فنبقي الرمز صالحًا بدل أن يصل رمز ملغى
        if (e instanceof Error && e.name === "TimeoutError") return;
        return e instanceof SmsError ? e.message : "تعذّر إرسال الرمز، جرّب مرة أخرى";
      }
    },
  };
}
