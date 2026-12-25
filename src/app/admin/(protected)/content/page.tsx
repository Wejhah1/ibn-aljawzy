import { createClient } from "@/lib/supabase/server";
import { renamed } from "@/lib/settings";
import { ContentClient } from "./content-client";

export default async function ContentPage() {
  const supabase = await createClient();

  const [{ data: homepageSettings }, { data: news }] = await Promise.all([
    supabase.from("app_settings").select("key, value").eq("category", "homepage"),
    supabase.from("news_posts").select("*").order("published_at", { ascending: false }),
  ]);
  // الصفحة الرئيسية تتجاهل النص الذي فيه الاسم القديم، فلا يُعرض هنا
  const text = (key: string) => {
    const v = homepageSettings?.find((s) => s.key === key)?.value;
    return typeof v === "string" && !v.includes("ابن الجوزي") ? v : "";
  };
  const homepage = { hero_title: text("hero_title"), hero_subtitle: text("hero_subtitle") };

  return <ContentClient homepage={homepage} news={(news ?? []).map((n) => ({ ...n, title: renamed(n.title), body: n.body && renamed(n.body) }))} />;
}
