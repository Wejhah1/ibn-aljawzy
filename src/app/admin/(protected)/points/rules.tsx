"use client";

import { useState } from "react";
import { toast } from "sonner";
import type { PointRules } from "@/lib/points";
import type { IconName } from "@/lib/id/icons";
import { LEVELS } from "@/lib/id/levels";
import { fmt } from "@/lib/id/words";
import { Art, Sq } from "@/components/id/ui";
import { Switch } from "@/components/id/controls";
import { saveAutoPointsSettingsAction, type AutoPointsSettings } from "../attendance/actions";
import { savePointRulesAction } from "./actions";

/** النقاط التي تُحتسب وحدها، والمستويات */
export function Rules({ seasonId, rules: r0, attendance: a0 }: { seasonId: string; rules: PointRules; attendance: AutoPointsSettings }) {
  const [r, setR] = useState(r0);
  const [a, setA] = useState(a0);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const on = r.on || a.isEnabled;
  const setOn = (v: boolean) => {
    setR({ ...r, on: v });
    setA({ ...a, isEnabled: v });
    setDirty(true);
  };
  const att = (k: "pointsPresent" | "pointsLate" | "pointsExcused" | "pointsAbsent") => [a[k], (v: number) => setA({ ...a, [k]: v })] as const;
  const tas = (k: Exclude<keyof PointRules, "on">) => [r[k], (v: number) => setR({ ...r, [k]: v })] as const;
  const groups: [string, [IconName, string, readonly [number, (v: number) => void]][]][] = [
    ["الحضور", [
      ["حاضر", "حضر", att("pointsPresent")],
      ["متأخر", "تأخر", att("pointsLate")],
      ["مستأذن", "استأذن", att("pointsExcused")],
      ["غائب", "غاب بلا عذر", att("pointsAbsent")],
    ]],
    ["الحفظ", [
      ["حفظ", "أتمّ المطلوب", tas("hifz")],
      ["تسميع", "كل وجه زائد", tas("hifzMore")],
      ["تكريم", "سمّع «ممتاز»", tas("best")],
      ["تراجع", "لم يحفظ", tas("hifzFail")],
    ]],
    ["المراجعة", [
      ["مراجعة", "أتمّ المطلوب", tas("murajaa")],
      ["تسميع", "كل وجه زائد", tas("murajaaMore")],
      ["تراجع", "لم يراجع", tas("murajaaFail")],
    ]],
  ];
  const save = async () => {
    setSaving(true);
    const [x, y] = await Promise.all([savePointRulesAction(r), saveAutoPointsSettingsAction(seasonId, a)]).catch(() => [{ error: "network" }, { error: "network" }]);
    setSaving(false);
    if (x.error || y.error) return void toast.error("لم تُحفظ القواعد، جرّب مرة أخرى");
    setDirty(false);
    toast.success("حُفظت القواعد، وتسري من الآن");
  };
  return (
    <div>
      <div className="wcard mb-3.5 flex items-center gap-3.5">
        <span className="flex-1 leading-snug">
          <b>احتسبها تلقائيًا</b>
          <small className="block" style={{ color: "var(--soft)" }}>
            حين يحضّر المعلم أو يقيّم، تصل النقاط إلى الطالب
          </small>
        </span>
        <Switch on={on} onChange={setOn} label="احتساب تلقائي" />
      </div>
      <fieldset disabled={!on} style={on ? undefined : { opacity: 0.5 }}>
        {groups.map(([title, rows]) => (
          <section key={title} className="mb-4">
            <h2 className="mb-2 text-[20px]">{title}</h2>
            <div className="list">
              {rows.map(([ic, t, [v, set]]) => (
                <div key={t} className="li">
                  <Sq icon={ic} />
                  <span className="x">
                    <b>{t}</b>
                  </span>
                  <Amount
                    label={`${title}، ${t}`}
                    value={v}
                    onChange={(n) => {
                      set(n);
                      setDirty(true);
                    }}
                  />
                </div>
              ))}
            </div>
          </section>
        ))}
        <div className="wcard grid gap-2 leading-snug" style={{ color: "var(--soft)" }}>
          <p>انزل تحت الصفر ليصير خصمًا.</p>
          <p>«المطلوب» منهج كل طالب كما وضعته، ومن سمّع أقل منه لا يأخذ نقاطًا. التعويض بلا نقاط، و«الزائد» ما فوق المطلوب والتعويض معًا.</p>
          <p>إن غيّرت حالة الطالب أو تقديره تبدّلت نقاط يومه ولم تتكرر، ويوم الإجازة بلا نقاط حضور ولا خصم.</p>
        </div>
      </fieldset>
      <button type="button" className="btn w mt-3.5" disabled={!dirty || saving} onClick={save}>
        {saving ? "لحظة" : dirty ? "احفظ القواعد" : "القواعد محفوظة"}
      </button>
      <div className="lv mt-[18px]">
        <h2>كل مستوى تتفتح بتلات أكثر</h2>
        <div>
          {LEVELS.map((v, k) => (
            <span key={v}>
              <i>
                <Art k={`L${k + 1}`} w={52} style={{ width: "84%" }} />
              </i>
              <b>المستوى {k + 1}</b>
              <br />
              {k ? `من ${fmt(v)}` : "من أول نقطة"}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

/** زيادة ونقص بالأزرار، أو كتابة الرقم مباشرة. الخصم بالأحمر. */
function Amount({ label, value: v, onChange }: { label: string; value: number; onChange: (n: number) => void }) {
  const [text, setText] = useState<string | null>(null);
  const put = (n: number) => onChange(Math.max(-1000, Math.min(1000, n)));
  const type = (raw: string) => {
    const t = raw.replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).replace(/[−–]/g, "-");
    if (!/^[+-]?\d{0,4}$/.test(t)) return;
    setText(t);
    if (/\d/.test(t)) put(Number(t));
  };
  return (
    <>
      <button type="button" className="sb2" aria-label={`أنقص نقاط ${label}`} onClick={() => put(v > 5 ? Math.max(5, v - 5) : v <= -5 ? v - 5 : v - 1)}>
        −
      </button>
      <input
        dir="ltr"
        className="w-[56px] rounded-[12px] bg-transparent text-center text-[21px] font-bold"
        style={{ color: v < 0 ? "var(--red)" : v ? "var(--leaf)" : "var(--soft)" }}
        aria-label={`نقاط ${label}`}
        value={text ?? (v > 0 ? `+${v}` : String(v))}
        onFocus={(e) => e.target.select()}
        onChange={(e) => type(e.target.value)}
        onBlur={() => setText(null)}
      />
      <button type="button" className="sb2" aria-label={`زد نقاط ${label}`} onClick={() => put(v >= 5 ? v + 5 : v < -5 ? Math.min(-5, v + 5) : v + 1)}>
        +
      </button>
    </>
  );
}
