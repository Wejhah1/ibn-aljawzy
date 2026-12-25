import { createClient } from "@/lib/supabase/server";
import { isTrial } from "@/lib/trial";
import { getWaNote } from "@/lib/whatsapp-inbox";
import { fetchMedia } from "@/lib/whatsapp-trial";

const INLINE = /^(image\/(jpeg|png|webp)|audio\/|video\/|application\/pdf)/;

/** صورة أو صوت أرسله ولي الأمر، يمر عبر الموقع لفريق الإدارة وحده */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!isTrial()) return new Response(null, { status: 404 });
  const { data: staff } = await (await createClient()).rpc("is_staff");
  if (!staff) return new Response(null, { status: 401 });
  const media = (await getWaNote((await params).id))?.media;
  if (!media) return new Response(null, { status: 404 });
  const got = await fetchMedia(media.id, req.headers.get("range")).catch(() => null);
  if (!got?.ok) return new Response("انتهت مدة هذا المرفق عند واتساب", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  const h = new Headers({
    "Content-Type": INLINE.test(media.mime) ? media.mime : "application/octet-stream",
    "Content-Disposition": INLINE.test(media.mime) ? "inline" : "attachment",
    "X-Content-Type-Options": "nosniff",
    "Cache-Control": "private, max-age=3600",
    "Accept-Ranges": "bytes",
  });
  for (const k of ["content-length", "content-range"]) if (got.headers.get(k)) h.set(k, got.headers.get(k)!);
  return new Response(got.body, { status: got.status, headers: h });
}
