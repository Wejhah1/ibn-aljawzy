"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { MAX_PAGES, nPages, type Plan } from "@/lib/plan";
import { nStudents } from "@/lib/id/words";
import { Seg, Sheet } from "@/components/id/controls";
import { savePlansAction, saveStudentPlanAction } from "@/app/admin/(protected)/plan/actions";

const NET = "لم يُحفظ، تأكد من الاتصال ثم جرّب مرة أخرى";

function Amount({ title, value, onChange, zero }: { title: string; value: number | null; onChange: (v: number) => void; zero: string }) {
  const v = value ?? 0;
  return (
    <div className="li">
      <span className="x">
        <b>{title}</b>
        <small>{value === null ? "لم يوضع" : v ? nPages(v) : zero}</small>
      </span>
      <button type="button" className="sb2" aria-label={`${title}، أنقص نصف وجه`} disabled={!v} onClick={() => onChange(Math.max(0, v - 0.5))}>
        −
      </button>
      <b className="w-10 text-center text-[21px]" aria-hidden>
        {v}
      </b>
      <button type="button" className="sb2" aria-label={`${title}، زد نصف وجه`} disabled={v >= MAX_PAGES} onClick={() => onChange(v + 0.5)}>
        +
      </button>
    </div>
  );
}
const Daily = ({ plan, onChange }: { plan: Plan; onChange: (p: Plan) => void }) => (
  <div className="list">
    <Amount title="الحفظ" value={plan.h} zero="بلا حفظ" onChange={(h) => onChange({ ...plan, h })} />
    <Amount title="المراجعة" value={plan.m} zero="بلا مراجعة" onChange={(m) => onChange({ ...plan, m })} />
  </div>
);

function useSave(onClose: () => void) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const save = async (run: () => Promise<{ error?: string }>, done: string) => {
    setBusy(true);
    const r = await run().catch(() => ({ error: NET }));
    setBusy(false);
    if (r.error) return void toast.error(r.error);
    toast(done);
    router.refresh();
    onClose();
  };
  return { busy, save };
}

/** منهج طالب وما عليه من تعويض */
export function StudentPlanSheet({ id, name, plan: first, owe: before, onClose }: { id: string; name: string; plan: Plan; owe: { h: number; m: number }; onClose: () => void }) {
  const [plan, setPlan] = useState(first);
  const [owe, setOwe] = useState(before);
  const { busy, save } = useSave(onClose);
  return (
    <Sheet label={`منهج ${name}`} onClose={onClose}>
      <h2>{name}</h2>
      <p className="mt-3 mb-2 font-bold">منهجه كل يوم</p>
      <Daily plan={plan} onChange={setPlan} />
      <p className="mt-5 font-bold">تعويضه الآن</p>
      <p className="mb-2 text-[15px]">«لم يحفظ» والغياب بلا عذر يُضافان وحدهما.</p>
      <div className="list">
        <Amount title="من الحفظ" value={owe.h} zero="لا تعويض عليه" onChange={(h) => setOwe({ ...owe, h })} />
        <Amount title="من المراجعة" value={owe.m} zero="لا تعويض عليه" onChange={(m) => setOwe({ ...owe, m })} />
      </div>
      <button type="button" className="btn w mt-5" disabled={busy} onClick={() => save(() => saveStudentPlanAction(id, plan, owe), "حُفظ منهجه")}>
        {busy ? "لحظة" : "احفظ"}
      </button>
    </Sheet>
  );
}

export function CirclePlanSheet({ name, ids, none, onClose }: { name: string; ids: string[]; none: string[]; onClose: () => void }) {
  const mixed = none.length > 0 && none.length < ids.length;
  const [plan, setPlan] = useState<Plan>({ h: 1, m: 1 });
  const [who, setWho] = useState<"none" | "all">(mixed ? "none" : "all");
  const { busy, save } = useSave(onClose);
  const to = who === "none" ? none : ids;
  return (
    <Sheet label={`منهج حلقة ${name}`} onClose={onClose}>
      <h2>منهج حلقة {name}</h2>
      <p className="mt-1 mb-3">كم وجهًا على كل طالب كل يوم؟</p>
      <Daily plan={plan} onChange={setPlan} />
      {mixed && (
        <div className="mt-4">
          <Seg label="لمن" value={who} onChange={setWho} items={[["none", "من بلا منهج"], ["all", "الحلقة كلها"]] as const} />
        </div>
      )}
      {who === "all" && none.length < ids.length && <p className="note mt-3">سيحل محل منهج من سبق أن وُضع منهجه.</p>}
      <button type="button" className="btn w mt-5" disabled={busy} onClick={() => save(() => savePlansAction(to, plan), "حُفظ المنهج")}>
        {busy ? "لحظة" : `ضعه: ${nStudents(to.length)}`}
      </button>
    </Sheet>
  );
}
