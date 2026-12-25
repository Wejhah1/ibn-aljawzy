"use client";

import { useState } from "react";
import { circleStyle } from "@/lib/id/circles";
import { nStudents } from "@/lib/id/words";
import { nPages, owedText, planText, type Plan } from "@/lib/plan";
import { circleVars, Go, Icon, ShamsaSmall } from "@/components/id/ui";
import { Chips, Seg } from "@/components/id/controls";
import { CirclePlanSheet, StudentPlanSheet } from "@/components/students/plan-sheet";

export interface PlanRow {
  id: string;
  name: string;
  circleId: string | null;
  circle: string | null;
  plan: Plan;
  owe: { h: number; m: number };
  /** رسالة جاهزة لولي أمره */
  wa: string | null;
}

export function PlanClient({ rows, circles, owing, first }: { rows: PlanRow[]; circles: { id: string; name: string }[]; owing: boolean; first?: string }) {
  const [tab, setTab] = useState<"plan" | "owe">(owing ? "owe" : "plan");
  const [circle, setCircle] = useState(owing ? "" : (first ?? circles[0]?.id ?? ""));
  const [edit, setEdit] = useState<PlanRow | null>(null);
  const [all, setAll] = useState(false);
  const debt = (r: PlanRow) => r.owe.h + r.owe.m;
  const late = rows.filter((r) => debt(r) > 0).sort((a, b) => debt(b) - debt(a));
  const mine = (tab === "owe" ? late : rows).filter((r) => !circle || r.circleId === circle);
  const none = mine.filter((r) => r.plan.h === null && r.plan.m === null);
  const c = circles.find((x) => x.id === circle);
  return (
    <main className="pad" style={{ maxWidth: 820, ...(c && circleVars(circleStyle(c.name))) }}>
      <Seg
        label="العرض"
        value={tab}
        onChange={(v) => {
          setTab(v);
          setCircle(v === "owe" ? "" : circle || (circles[0]?.id ?? ""));
        }}
        items={[["plan", "المنهج"], ["owe", late.length ? `عليهم تعويض، ${late.length}` : "عليهم تعويض"]] as const}
      />
      <div className="mt-3.5">
        <Chips label="الحلقة" value={circle} onChange={setCircle} items={[...(tab === "owe" ? [["", "الكل"] as const] : []), ...circles.map((x) => [x.id, circleStyle(x.name).short] as const)]} />
      </div>

      {tab === "plan" && c && (
        <button type="button" className="big mt-4" onClick={() => setAll(true)}>
          <Icon name="حفظ" size={42} />
          <span>
            <b style={{ fontSize: 21 }}>منهج واحد للحلقة كلها</b>
            {none.length ? `${none.length === mine.length ? "لم يوضع منهج أحد بعد" : `بقي ${nStudents(none.length)} بلا منهج`}` : "ثم عدّل من يختلف منهم"}
          </span>
          <Go />
        </button>
      )}

      {mine.length ? (
        <div className="list mt-4">
          {mine.map((r) => (
            <div key={r.id} className="li">
              <button type="button" className="flex min-w-0 flex-1 items-center gap-3 text-start" onClick={() => setEdit(r)}>
                {tab === "owe" && <ShamsaSmall i={circleStyle(r.circle).i} w={36} />}
                <span className="x">
                  <b>{r.name}</b>
                  <small>{tab === "owe" ? (r.owe.h && r.owe.m ? owedText(r.owe.h, r.owe.m) : r.owe.h ? "من الحفظ" : "من المراجعة") : planText(r.plan) || "لم يوضع منهجه"}</small>
                </span>
                {tab === "plan" && debt(r) > 0 && (
                  <span className="pill" style={{ background: "var(--ambl)", color: "var(--amb)" }}>
                    تعويض {debt(r)}
                  </span>
                )}
                {tab === "owe" ? <b className="text-[20px] whitespace-nowrap">{nPages(debt(r))}</b> : <Go />}
              </button>
              {tab === "owe" && r.wa && (
                <a href={r.wa} target="_blank" rel="noopener noreferrer" className="ib" style={{ background: "var(--l)", color: "var(--c)" }} aria-label={`راسل ولي أمر ${r.name}`}>
                  <Icon name="رسالة" size={22} />
                </a>
              )}
            </div>
          ))}
        </div>
      ) : (
        <p className="wcard mt-4 text-center">{tab === "owe" ? "لا تعويض على أحد، والحمد لله." : "لا طلاب في هذه الحلقة."}</p>
      )}

      {edit && <StudentPlanSheet id={edit.id} name={edit.name} plan={edit.plan} owe={edit.owe} onClose={() => setEdit(null)} />}
      {all && c && <CirclePlanSheet name={circleStyle(c.name).short} ids={mine.map((r) => r.id)} none={none.map((r) => r.id)} onClose={() => setAll(false)} />}
    </main>
  );
}
