"use server";

import { createClient } from "@/lib/supabase/server";
import { studentSearchFilter } from "@/lib/text";

export interface GlobalSearchStudent {
  id: string;
  code: string;
  full_name: string;
}

export async function globalSearchStudentsAction(query: string): Promise<GlobalSearchStudent[]> {
  const filter = studentSearchFilter(query, { phone: true });
  if (!filter) return [];
  const supabase = await createClient();
  const { data } = await supabase
    .from("students")
    .select("id, code, full_name")
    .or(filter)
    .limit(8);
  return data ?? [];
}
