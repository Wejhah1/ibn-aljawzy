import { isTrial } from "@/lib/trial";
import { isHookKey } from "@/lib/whatsapp-inbox";
import { receiveFromMeta } from "@/lib/whatsapp-trial";

/** ردود أولياء الأمور في واتساب تصل من Meta إلى هنا. في نسخة التجربة فقط الآن. */
const no = () => new Response(null, { status: 404 });

export async function GET(req: Request, { params }: { params: Promise<{ key: string }> }) {
  const q = new URL(req.url).searchParams;
  if (!isTrial() || !isHookKey((await params).key) || !isHookKey(q.get("hub.verify_token")) || q.get("hub.mode") !== "subscribe") return no();
  return new Response(q.get("hub.challenge") ?? "", { headers: { "Content-Type": "text/plain" } });
}

export async function POST(req: Request, { params }: { params: Promise<{ key: string }> }) {
  if (!isTrial() || !isHookKey((await params).key)) return no();
  const body = await req.json().catch(() => null);
  try {
    if (body) await receiveFromMeta(body);
  } catch (e) {
    // رد غير 200 يجعل Meta تعيد المحاولة، فلا تضيع الرسالة
    console.error("استقبال واتساب:", e instanceof Error ? e.message : "خطأ");
    return new Response(null, { status: 500 });
  }
  return new Response("ok");
}
