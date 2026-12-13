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
      <h1 className="max-md:hidden text-[22px] leading-[30px] font-bold text-ink mb-(--space-2)">استيراد الطلاب من Excel</h1>
      <p className="text-sm text-ink-muted mb-(--space-6)">
        إضافة طلاب جدد من ملف التسجيل، أو تحديث بيانات الطلاب الحاليين بمطابقة عمود &quot;الكود&quot;.
      </p>
      <ImportClient currentSeason={currentSeason} existingCircles={(circles ?? []).map((c) => c.name)} />
    </main>
  );
}
