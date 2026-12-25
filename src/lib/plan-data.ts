import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/types";
import { listDocs } from "@/lib/docs";
import { NO_PLAN, owed, type Ledger, type Plan } from "@/lib/plan";

/** منهج كل طالب، وما عليه من تعويض حتى يوم بعينه */
export async function getPlans(db: SupabaseClient<Database>, from: string, to: string) {
  const [plans, ledgers] = await Promise.all([listDocs<Plan>(db, "plan"), listDocs<Ledger>(db, "makeup")]);
  const P = new Map(plans.map((d) => [d.key, d.value]));
  const L = new Map(ledgers.map((d) => [d.key, d.value]));
  return {
    plan: (id: string) => P.get(id) ?? NO_PLAN,
    ledger: (id: string) => L.get(id),
    owe: (id: string, skip?: string) => ({ h: owed(L.get(id), "h", from, to, skip), m: owed(L.get(id), "m", from, to, skip) }),
  };
}
/** رسالة لولي أمر من عليه تعويض */
export const makeupMessage = (name: string, text: string, program: string) =>
  `السلام عليكم ورحمة الله وبركاته\nنفيدكم أن على ابنكم ${name} تعويضًا في الحلقة: ${text}.\nنأمل إعانته على إتقانه في البيت، بارك الله فيكم.\n${program}`;
