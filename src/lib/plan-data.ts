import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/types";
import { listDocs } from "@/lib/docs";
import { getStudyDays, listAbsences } from "@/lib/days";
import { owed, type Ledger, type Plan } from "@/lib/plan";

/** منهج الطلاب (أو طالب واحد)، وما عليهم من تعويض حتى يوم بعينه */
export async function getPlans(db: SupabaseClient<Database>, season: { id: string; start_date: string }, to: string, only?: string) {
  const [plans, ledgers, absences, days] = await Promise.all([listDocs<Plan>(db, "plan", only ? { key: only } : {}), listDocs<Ledger>(db, "makeup", only ? { key: only } : {}), listAbsences(db, season.id, only), getStudyDays(db, season.id)]);
  const P = new Map(plans.map((d) => [d.key, d.value]));
  const L = new Map(ledgers.map((d) => [d.key, d.value]));
  const date = new Map(days.map((d) => [d.id, d.date]));
  const away = new Map<string, string[]>();
  for (const a of absences) if (date.has(a.day)) away.set(a.student, [...(away.get(a.student) ?? []), date.get(a.day)!]);
  const owe = (id: string, skip?: string, plan = P.get(id)) => {
    const o = { ledger: L.get(id), plan, away: away.get(id), from: season.start_date, to, skip };
    return { h: owed("h", o), m: owed("m", o) };
  };
  return {
    plan: (id: string): Plan => ({ h: P.get(id)?.h ?? null, m: P.get(id)?.m ?? null }),
    /** المنهج مع تواريخه، للحفظ عليه */
    saved: (id: string) => P.get(id) ?? null,
    ledger: (id: string) => L.get(id),
    owe,
  };
}
/** رسالة لولي أمر من عليه تعويض */
export const makeupMessage = (name: string, text: string, program: string) =>
  `السلام عليكم ورحمة الله وبركاته\nنفيدكم أن على ابنكم ${name} تعويضًا في الحلقة: ${text}.\nنأمل إعانته على إتقانه في البيت، بارك الله فيكم.\n${program}`;
