import { createAdminClient } from "@/lib/supabase/admin";
import { getDoc } from "@/lib/docs";

/** صور الأخبار التي رفعتها الإدارة. الاسم «معرّف-عرض×ارتفاع»، والصورة لا تتغيّر أبدًا فتبقى محفوظة عند الزائر. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = (await params).id.match(/^([0-9a-f-]{36})-\d+x\d+$/)?.[1];
  const doc = id ? await getDoc<{ d: string }>(createAdminClient(), "photo", id).catch(() => null) : null;
  if (!doc) return new Response(null, { status: 404 });
  return new Response(Buffer.from(doc.d, "base64"), {
    headers: { "Content-Type": "image/jpeg", "X-Content-Type-Options": "nosniff", "Cache-Control": "public, max-age=31536000, s-maxage=31536000, immutable" },
  });
}
