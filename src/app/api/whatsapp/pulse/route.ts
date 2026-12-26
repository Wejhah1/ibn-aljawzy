import { isTrial } from "@/lib/trial";
import { seesChat } from "@/lib/whatsapp-access";
import { listWaNotes } from "@/lib/whatsapp-inbox";

/** بصمة المحادثة: تتغيّر حين تصل رسالة، فتُحدّث الصفحة المفتوحة نفسها */
export async function GET() {
  if (!isTrial()) return new Response(null, { status: 404 });
  if (!(await seesChat())) return new Response(null, { status: 401 });
  const notes = await listWaNotes();
  return Response.json({ mark: `${notes.length}:${notes.filter((n) => n.wa === "failed").length}` }, { headers: { "Cache-Control": "no-store" } });
}
