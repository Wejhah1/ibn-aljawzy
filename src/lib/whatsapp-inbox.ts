import "server-only";
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Json } from "@/lib/supabase/types";
import { isTrial, TRIAL_NOTES } from "@/lib/trial";
import { MAJD } from "@/lib/trial-id";

/**
 * محادثة واتساب التجربة. تُحفظ في مخزن التجربة بشكل صفوف parent_notes، وتركّبها trial.ts على
 * الجدول عند القراءة، فتظهر في ملف الطالب والتنبيهات والرئيسية كأي رسالة، ولا يُكتب شيء حقيقي.
 */
export interface WaNote {
  id: string;
  student_id: string;
  sender: "parent" | "admin";
  sender_profile_id: string | null;
  message: string;
  is_read_by_admin: boolean;
  is_read_by_parent: boolean;
  created_at: string;
  wa?: "in" | "sent" | "failed";
  /** وقت الاستلام: يرتّب رسائل الثانية الواحدة، فوقت واتساب بالثواني */
  seq?: number;
  media?: { id: string; mime: string };
}
const DAY = 86_400_000;

/** معرّف ثابت من معرّف واتساب، حتى لا تتكرر الرسالة إن أعاد Meta إرسالها */
const idOf = (wamid: string) => {
  const h = createHash("sha256").update(wamid).digest("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`;
};

async function put(n: WaNote) {
  const { error } = await createAdminClient()
    .from("app_settings")
    .upsert([{ category: TRIAL_NOTES, key: n.id, value: n as unknown as Json, updated_at: new Date().toISOString() }], { onConflict: "category,key" });
  if (error) throw new Error(error.message);
}
async function get(id: string): Promise<WaNote | null> {
  const { data, error } = await createAdminClient().from("app_settings").select("value").eq("category", TRIAL_NOTES).eq("key", id).maybeSingle();
  if (error) throw new Error(error.message);
  return (data?.value as unknown as WaNote | undefined) ?? null;
}
export async function listWaNotes(): Promise<WaNote[]> {
  if (!isTrial()) return [];
  const { data } = await createAdminClient().from("app_settings").select("value").eq("category", TRIAL_NOTES).order("updated_at", { ascending: false }).limit(1000);
  return (data ?? []).map((r) => r.value as unknown as WaNote);
}
export const getWaNote = (id: string) => (isTrial() ? get(id) : Promise.resolve(null));

/** ينتهي الرد الحر بعد 24 ساعة من آخر رسالة وصلت من ولي الأمر في واتساب. 0 إن لم يراسلنا. */
export function windowEnds(notes: WaNote[]) {
  return Math.max(0, ...notes.filter((n) => n.wa === "in").map((n) => Date.parse(n.created_at) + DAY));
}

/** أين كتب ولي الأمر آخر رسالة؟ نرد عليه في المكان نفسه */
export function lastVia(notes: WaNote[]): "wa" | "portal" {
  const [last] = notes.filter((n) => n.sender === "parent").sort((a, b) => b.created_at.localeCompare(a.created_at) || (b.seq ?? 0) - (a.seq ?? 0));
  return last?.wa ? "wa" : "portal";
}

/** رسالة خرجت من المجمع إلى واتساب، من ردّ أو رسالة تلقائية */
export const recordSent = (wamid: string, message: string, by: string | null = null) =>
  put({ id: idOf(wamid), student_id: MAJD, sender: "admin", sender_profile_id: by, message, is_read_by_admin: true, is_read_by_parent: false, created_at: new Date().toISOString(), wa: "sent" });

/* ---------- ما يصل من Meta ---------- */
/** مفتاح الرابط الذي يعرفه Meta وحده، فلا يقبل الموقع رسالة من غيره */
export const hookKey = () => createHmac("sha256", process.env.SUPABASE_SERVICE_ROLE_KEY!).update("whatsapp-hook").digest("hex").slice(0, 40);
export function isHookKey(key: string | null) {
  const a = Buffer.from(key ?? "");
  const b = Buffer.from(hookKey());
  return a.length === b.length && timingSafeEqual(a, b);
}

interface Media {
  id?: string;
  mime_type?: string;
  caption?: string;
  filename?: string;
}
export interface Incoming {
  id: string;
  from: string;
  timestamp: string;
  type: string;
  text?: { body?: string };
  button?: { text?: string };
  interactive?: { button_reply?: { title?: string }; list_reply?: { title?: string } };
  location?: { latitude?: number; longitude?: number; name?: string };
  [kind: string]: unknown;
}
const KIND: Record<string, string> = { image: "صورة", audio: "رسالة صوتية", video: "مقطع فيديو", document: "ملف", sticker: "ملصق" };

function read(m: Incoming): Pick<WaNote, "message" | "media"> | null {
  if (m.type === "reaction") return null;
  if (KIND[m.type]) {
    const f = (m[m.type] ?? {}) as Media;
    return { message: f.caption || f.filename || KIND[m.type], media: f.id ? { id: f.id, mime: f.mime_type ?? "application/octet-stream" } : undefined };
  }
  const reply = m.text?.body ?? m.button?.text ?? m.interactive?.button_reply?.title ?? m.interactive?.list_reply?.title;
  if (reply) return { message: reply };
  if (m.type === "location" && m.location) return { message: `موقع${m.location.name ? `: ${m.location.name}` : ""}\nhttps://maps.google.com/?q=${Number(m.location.latitude)},${Number(m.location.longitude)}` };
  return { message: "رسالة من نوع لا يعرضه الموقع" };
}

export async function saveIncoming(m: Incoming) {
  const id = idOf(m.id);
  const body = read(m);
  if (!body || (await get(id))) return;
  const at = new Date(Number(m.timestamp) * 1000);
  await put({
    id,
    student_id: MAJD,
    sender: "parent",
    sender_profile_id: null,
    ...body,
    is_read_by_admin: false,
    is_read_by_parent: true,
    created_at: (Number.isNaN(at.getTime()) ? new Date() : at).toISOString(),
    wa: "in",
    seq: Date.now(),
  });
}
export async function markFailed(wamid: string) {
  const n = await get(idOf(wamid));
  if (n?.wa === "sent") await put({ ...n, wa: "failed" });
}
