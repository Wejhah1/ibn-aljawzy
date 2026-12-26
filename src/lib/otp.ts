import "server-only";
import { createHmac, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { headers } from "next/headers";
import { createAdminClient } from "@/lib/supabase/admin";
import { addDoc, deleteDoc, getDoc, listDocs, putDoc } from "@/lib/docs";
import { todayRiyadh } from "@/lib/date";
import { lastDigits } from "@/lib/phone";
import { toEnglishDigits } from "@/lib/text";
import { isTrial } from "@/lib/trial";
import { prepareCode } from "@/lib/whatsapp-trial";
import { checkSms, prepareSms } from "@/lib/sms";

/**
 * رمز التحقق من جوال ولي الأمر. يعمل في نسخة التجربة فقط إلى أن يُربط رقم المجمع،
 * وإلا لن يستطيع الأهالي الدخول.
 */
export const otpOn = () => isTrial();

/** login و join يصلان برسالة نصية، أو بواتساب إلى أن تُربط، و desk تعطيه الإدارة لمن لا يصله */
type Purpose = "login" | "join" | "desk";
interface Code {
  id: string;
  /** بصمة رمزنا، أو معرّف العملية عند المزوّد إن كان هو من ولّد الرمز */
  hash?: string;
  ext?: string;
  exp: number;
  at: number;
  sms: boolean;
}
const MINUTE = 60_000;
const TRIES = 5;
const SENDS_PER_DAY = 5;
const PER_NETWORK = 40;

const mac = (text: string) => createHmac("sha256", process.env.PARENT_SESSION_SECRET!).update(text).digest("hex");
const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));
const keyOf = (p: Purpose, phone: string) => `${p}:${lastDigits(phone)}`;

/** يحجز خانة من عدد محدود. الإضافة ترفض المفتاح المكرر، فلا تتجاوز الطلبات المتزامنة الحد. */
async function take(prefix: string, max: number) {
  const db = createAdminClient();
  for (let n = (await listDocs(db, "otp", { prefix })).length + 1; n <= max; n++) if (await addDoc(db, "otp", `${prefix}${n}`, {})) return true;
  return false;
}

async function tidy(key: string) {
  const db = createAdminClient();
  const today = `${key}:${todayRiyadh()}:`;
  for (const d of await listDocs(db, "otp", { prefix: `${key}:` })) if (!d.key.startsWith(today)) await deleteDoc(db, "otp", d.key);
}

async function create(purpose: Purpose, phone: string, minutes: number, sms = false) {
  const db = createAdminClient();
  const key = keyOf(purpose, phone);
  await tidy(key);
  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  const id = randomBytes(6).toString("hex");
  await putDoc(db, "otp", key, { id, hash: mac(`otp:${key}:${id}:${code}`), exp: Date.now() + minutes * MINUTE, at: Date.now(), sms } satisfies Code);
  return code;
}

/** يرسل رمزًا إلى الجوال. sent=false مع سبب مفهوم إن لم يمكن الإرسال. */
export async function sendCode(purpose: "login" | "join", phone: string): Promise<{ sent: boolean; sms?: boolean; note?: string }> {
  try {
    const db = createAdminClient();
    const key = keyOf(purpose, phone);
    const last = await getDoc<Code>(db, "otp", key);
    if (last && Date.now() - last.at < MINUTE) return { sent: true, sms: last.sms };
    const text = await prepareSms(purpose, phone);
    const sms = !!text;
    const ready: NonNullable<Awaited<ReturnType<typeof prepareSms>>> = text ?? (await prepareCode(phone));
    if (!ready.send && !ready.start) return { sent: false, note: ready.error };
    const ip = (await headers()).get("x-forwarded-for")?.split(",")[0].trim() ?? "";
    if (!(await take(`ip:${mac(`ip:${ip}`).slice(0, 16)}:${todayRiyadh()}:`, PER_NETWORK)) || !(await take(`${key}:${todayRiyadh()}:`, SENDS_PER_DAY)))
      return { sent: false, note: "أرسلنا رموزًا كثيرة اليوم. جرّب غدًا، أو تواصل مع الإدارة" };
    if (ready.start) {
      const r = await ready.start();
      if (!r.id) return { sent: false, note: r.error };
      await tidy(key);
      await putDoc(db, "otp", key, { id: randomBytes(6).toString("hex"), ext: r.id, exp: r.exp!, at: Date.now(), sms } satisfies Code);
      return { sent: true, sms };
    }
    const code = await create(purpose, phone, 10, sms);
    const error = await ready.send!(code);
    if (!error) return { sent: true, sms };
    await deleteDoc(db, "otp", key);
    return { sent: false, note: error };
  } catch (e) {
    console.error("رمز التحقق:", e instanceof Error ? e.message : "خطأ");
    return { sent: false, note: "تعذّر إرسال الرمز، جرّب مرة أخرى" };
  }
}

/** رمز تعطيه الإدارة لولي الأمر بنفسها، صالح ساعة */
export const deskCode = (phone: string) => create("desk", phone, 60);

/** يُستعمل الرمز مرة واحدة، وله خمس محاولات */
export async function checkCode(purposes: Purpose[], phone: string, typed: string): Promise<{ ok: boolean; error?: string }> {
  const code = toEnglishDigits(typed).replace(/\D/g, "");
  if (code.length !== 6) return { ok: false, error: "الرمز ستة أرقام" };
  const db = createAdminClient();
  let live = false;
  const found = await Promise.all(purposes.map(async (p) => ({ key: keyOf(p, phone), c: await getDoc<Code>(db, "otp", keyOf(p, phone)) })));
  // رموزنا أولًا، فرمز الإدارة يعمل ولو تعطل المزوّد
  for (const { key, c } of found.sort((a, b) => Number(!!a.c?.ext) - Number(!!b.c?.ext))) {
    if (!c || c.exp < Date.now() || !(await take(`${key}:${c.id}:`, TRIES))) continue;
    if (c.ext) {
      const r = await checkSms(c.ext, code).catch(() => null);
      if (!r) return { ok: false, error: "تعذّر التأكد من الرمز، جرّب مرة أخرى" };
      if (r.ok || r.over) await deleteDoc(db, "otp", key);
      if (r.ok) return { ok: true };
      if (!r.over) live = true;
      continue;
    }
    live = true;
    if (!c.hash || !same(mac(`otp:${key}:${c.id}:${code}`), c.hash)) continue;
    await deleteDoc(db, "otp", key);
    return { ok: true };
  }
  return { ok: false, error: live ? "الرمز غير صحيح" : "انتهى هذا الرمز، اطلب رمزًا جديدًا" };
}

/* ---------- جوال تأكد قبل قليل، حتى لا يُطلب الرمز لكل ابن ---------- */
export const JOIN_COOKIE = "join_phone";
export function joinProof(phone: string) {
  const body = `${phone}.${Date.now() + 60 * MINUTE}`;
  return `${body}.${mac(`join:${body}`)}`;
}
export function isJoinProof(proof: string | undefined, phone: string) {
  const [p, exp, sign] = (proof ?? "").split(".");
  return p === phone && Number(exp) > Date.now() && same(sign ?? "", mac(`join:${p}.${exp}`));
}
