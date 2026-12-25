import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { getDoc, putDoc } from "@/lib/docs";
import { isTrial } from "@/lib/trial";
import { open, seal, trialPhone } from "@/lib/whatsapp-trial";
import { toInternationalPhone } from "@/lib/whatsapp";

/**
 * رمز التحقق برسالة نصية عن طريق Authentica (docs.authentica.sa). في نسخة التجربة
 * لا يُرسل إلا إلى جوال التجربة المحفوظ.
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
  balance?: number;
  problem?: string;
}
export async function getSmsState(): Promise<SmsState> {
  const s = isTrial() ? await load() : null;
  if (!s) return { connected: false };
  try {
    return { connected: true, balance: (await call(open(s.key), "balance")).data?.balance };
  } catch (e) {
    return { connected: true, problem: e instanceof SmsError ? e.message : "تعذّر الاتصال بـ Authentica" };
  }
}

/** قراءة الرصيد تكفي للتأكد من المفتاح، ولا تُرسل شيئًا */
export async function saveSmsKey(key: string) {
  await call(key, "balance").catch((e) => {
    throw e instanceof SmsError && e.message.includes("مفتاح") ? e : new Error("تعذّر الاتصال بـ Authentica، جرّب مرة أخرى");
  });
  await putDoc(createAdminClient(), "whatsapp", "sms", { key: seal(key) });
}

/** قوالبهم العربية التي تذكر اسم التطبيق كما سُمّي عندهم. القالب الافتراضي إنجليزي. */
const TEMPLATE = { login: 5, join: 9 };

/** null إن لم تُربط الرسائل النصية بعد */
export async function prepareSms(purpose: keyof typeof TEMPLATE, phone: string): Promise<{ send?: (code: string) => Promise<string | undefined>; error?: string } | null> {
  if (!isTrial()) return null;
  const s = await load();
  if (!s) return null;
  const to = await trialPhone();
  if (!to || toInternationalPhone(phone) !== toInternationalPhone(to)) return { error: "في نسخة التجربة لا يصل الرمز إلا إلى جوال التجربة" };
  const key = open(s.key);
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
