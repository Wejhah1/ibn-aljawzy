import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/types";

export interface ProgramInfo {
  program_name: string;
  mosque_name: string;
  address: string;
  contact_phone: string;
}

const DEFAULTS: ProgramInfo = {
  program_name: "مجمع الطرباق القرآني",
  mosque_name: "مسجد الطرباق",
  address: "",
  contact_phone: "",
};

/** نصوص حُفظت قبل تغيير الاسم تُعرض بالاسم الجديد */
export const renamed = (s: string) => s.replace(/(?:حلقات|مجمع|برنامج)\s+ابن الجوزي(?:\s+القرآنية?)?/g, DEFAULTS.program_name);

export async function getProgramInfo(supabase: SupabaseClient<Database>): Promise<ProgramInfo> {
  const { data } = await supabase.from("app_settings").select("key, value").eq("category", "program_info");
  const info = { ...DEFAULTS };
  for (const row of data ?? []) {
    if (row.key in info) {
      (info as unknown as Record<string, unknown>)[row.key] = typeof row.value === "string" ? renamed(row.value) : row.value;
    }
  }
  return info;
}

export const REMOTE_STUDY_SETTING = { category: "remote_study", key: "enabled" } as const;

/** المفتاح العام لوضع الدراسة عن بعد: إذا كان مفعّلاً تظهر روابط كل الحلقات التي لها رابط. */
export async function getRemoteStudyEnabled(supabase: SupabaseClient<Database>): Promise<boolean> {
  const { data } = await supabase
    .from("app_settings")
    .select("value")
    .eq("category", REMOTE_STUDY_SETTING.category)
    .eq("key", REMOTE_STUDY_SETTING.key)
    .maybeSingle();
  return data?.value === true;
}
