import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { hijriDate } from "@/lib/date";
import { photoSize } from "@/lib/photo";
import { renamed } from "@/lib/settings";
import { Head } from "@/components/id/ui";
import { ShareLink } from "./share-link";

export default async function NewsPage({ params }: PageProps<"/news/[id]">) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const supabase = await createClient();
  const { data: n } = await supabase.from("news_posts").select("title, body, image_url, category, published_at").eq("id", id).eq("is_published", true).maybeSingle();
  if (!n) notFound();
  const size = n.image_url ? photoSize(n.image_url) : null;
  return (
    <main className="id-page min-h-dvh">
      <Head title={n.category} sub={hijriDate(n.published_at)} back="/" />
      <article className="pad" style={{ maxWidth: 720 }}>
        <h1>{renamed(n.title)}</h1>
        {n.image_url && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={n.image_url} alt="" width={size?.width} height={size?.height} className="mx-auto my-[18px] h-auto max-h-[82dvh] w-auto max-w-full rounded-[22px]" />
        )}
        <p className="mt-4 text-[18px] leading-[1.85] whitespace-pre-line">{n.body && renamed(n.body)}</p>
        <ShareLink title={renamed(n.title)} />
      </article>
    </main>
  );
}
