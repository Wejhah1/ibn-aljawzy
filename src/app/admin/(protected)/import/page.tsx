import { createClient } from "@/lib/supabase/server";
import { ImportClient } from "./import-client";

export default async function ImportPage() {
  const supabase = await createClient();
  const { data: currentSeason } = await supabase.from("seasons").select("id, name").eq("status", "current").maybeSingle();

  const { data: circles } = currentSeason
    ? await supabase.from("circles").select("name").eq("season_id", currentSeason.id).order("name")
    : { data: [] as { name: string }[] };

  return (
    <main className="p-(--space-4) md:p-(--space-8) max-w-[1100px] mx-auto">
      <h1 className="hidden text-[22px] leading-[30px] font-bold text-ink mb-(--space-2)">استيراد الطلاب من Excel</h1>
      <ImportClient currentSeason={currentSeason} existingCircles={(circles ?? []).map((c) => c.name)} />
    </main>
  );
}
