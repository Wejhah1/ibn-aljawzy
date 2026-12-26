"use client";

import { useRef, useState } from "react";
import { toast } from "sonner";
import { MANUAL_MAX, type ManualPoint, type PointRules } from "@/lib/points";
import type { IconName } from "@/lib/id/icons";
import { nPages } from "@/lib/plan";
import { LEVELS } from "@/lib/id/levels";
import { fmt } from "@/lib/id/words";
import { Art, Icon, Sq } from "@/components/id/ui";
import { Switch } from "@/components/id/controls";
import { saveAutoPointsSettingsAction, type AutoPointsSettings } from "../attendance/actions";
import { savePointRulesAction } from "./actions";

/** النقاط التي تُحتسب وحدها، وبنود المشرفين اليدوية للقائمة المعلّقة، والمستويات */
export function Rules({ seasonId, rules: r0, attendance: a0, manual: m0, onPaper }: { seasonId: string; rules: PointRules; attendance: AutoPointsSettings; manual: ManualPoint[]; onPaper: () => void }) {
  const [r, setR] = useState(r0);
  const [a, setA] = useState(a0);
  const nextId = useRef(m0.length);
  const [manual, setManual] = useState(() => m0.map((x, id) => ({ ...x, id })));
  const editManual = (L: typeof manual) => {
    setManual(L);
    setDirty(true);
  };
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
      ["تكريم", "سمّع «ممتاز»", tas("best")],
      ["تراجع", "لم يحفظ", tas("hifzFail")],
    ]],
    ["المراجعة", [
      ["مراجعة", "أتمّ المطلوب", tas("murajaa")],
      ["تراجع", "لم يراجع", tas("murajaaFail")],
    ]],
  ];
  const half = nPages(r.moreMax / 2);
  const more: [string, string, Exclude<keyof PointRules, "on">][] = [
    ["منهجه أقل من وجه", "لكل نصف وجه زائد", "more0"],
    ["منهجه وجه أو وجه ونصف", "لكل نصف وجه زائد", "more1"],
    ["منهجه وجهان فأكثر", "لكل نصف وجه زائد", "more2"],
    ["أكثر ما يُحسب في اليوم", r.moreMax ? `بالأنصاف، أي ${half}` : "لا يُحسب زائد الحفظ", "moreMax"],
    ["المراجعة، للجميع", "لكل وجه زائد", "mMore"],
    ["أكثر ما يُحسب من المراجعة", r.mMoreMax ? `في اليوم، أي ${nPages(r.mMoreMax)}` : "لا يُحسب زائد المراجعة", "mMoreMax"],
  ];
  const save = async () => {
    setSaving(true);
    const [x, y] = await Promise.all([savePointRulesAction({ ...r, on }, manual.map(({ t, p }) => ({ t, p }))), saveAutoPointsSettingsAction(seasonId, { ...a, isEnabled: on })]).catch(() => [{ error: "network" }, { error: "network" }]);
    setSaving(false);
    if (x.error || y.error) return void toast.error("لم تُحفظ القائمة، جرّب مرة أخرى");
    setDirty(false);
    // البند بلا نص لا يُحفظ
    setManual((L) => L.filter((x) => x.t.trim()));
    toast.success("حُفظت القائمة، وتسري من الآن");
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
        <section className="mb-4">
          <h2 className="text-[20px]">من زاد على المطلوب</h2>
          <p className="mb-2 leading-snug" style={{ color: "var(--soft)" }}>
            كلما كبر منهج الطالب كانت الزيادة أصعب عليه، فترتفع قيمتها.
          </p>
          <div className="list">
            {more.map(([t, sub, k]) => (
              <div key={k} className="li">
                <span className="x">
                  <b>{t}</b>
                  <small>{sub}</small>
                </span>
                <Amount
                  label={t}
                  value={r[k] as number}
                  plain={k === "moreMax" || k === "mMoreMax"}
                  min={0}
                  onChange={(n) => {
                    setR({ ...r, [k]: n });
                    setDirty(true);
                  }}
                />
              </div>
            ))}
          </div>
        </section>
        <div className="wcard grid gap-2 leading-snug" style={{ color: "var(--soft)" }}>
          <p>انزل تحت الصفر ليصير خصمًا. وما قيمته صفر لا يظهر في الورقة.</p>
          <p>«المطلوب» منهج كل طالب كما وضعته، ومن سمّع أقل منه لا يأخذ نقاطًا. التعويض بلا نقاط، و«الزائد» ما فوق المطلوب والتعويض معًا.</p>
          <p>إن غيّرت حالة الطالب أو تقديره تبدّلت نقاط يومه ولم تتكرر، ويوم الإجازة بلا نقاط حضور ولا خصم.</p>
        </div>
      </fieldset>
      <section className="mt-6">
        <h2 className="text-[20px]">يمنحها المشرفون</h2>
        <p className="mb-2 leading-snug" style={{ color: "var(--soft)" }}>
          بنود تظهر في الورقة المعلّقة، ويمنح المشرف نقاطها بيده.
        </p>
        <div className="list">
          {manual.map((x, k) => (
            <div key={x.id} className="li flex-wrap">
              <input
                className="min-h-11 w-full rounded-[12px] px-3 text-[17px] font-bold"
                style={{ background: "var(--bg)" }}
                placeholder="مثال: ساعد زميله"
                aria-label={`نص البند ${k + 1}`}
                maxLength={70}
                autoFocus={!x.t && k >= m0.length}
                value={x.t}
                onChange={(e) => editManual(manual.map((y) => (y.id === x.id ? { ...y, t: e.target.value } : y)))}
              />
              <button type="button" className="lnk me-auto" onClick={() => editManual(manual.filter((y) => y.id !== x.id))}>
                احذف
              </button>
              <Amount label={x.t || `البند ${k + 1}`} value={x.p} onChange={(p) => editManual(manual.map((y) => (y.id === x.id ? { ...y, p } : y)))} />
            </div>
          ))}
          {manual.length < MANUAL_MAX && (
            <button type="button" className="li justify-center font-bold" style={{ color: "var(--c)" }} onClick={() => editManual([...manual, { t: "", p: 5, id: nextId.current++ }])}>
              <Icon name="زائد" size={22} />
              أضف بندًا
            </button>
          )}
        </div>
      </section>
      <button type="button" className="btn w mt-3.5" disabled={!dirty || saving} onClick={save}>
        {saving ? "لحظة" : dirty ? "احفظ القائمة" : "القائمة محفوظة"}
      </button>
      <button type="button" className="btn g w mt-2.5" disabled={dirty || saving} onClick={onPaper}>
        <Icon name="طباعة" size={22} />
        {dirty ? "بعد الحفظ تطبع الورقة" : "ورقة النقاط للطباعة"}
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
function Amount({ label, value: v, onChange, min = -1000, plain }: { label: string; value: number; onChange: (n: number) => void; min?: number; plain?: boolean }) {
  const [text, setText] = useState<string | null>(null);
  const put = (n: number) => onChange(Math.max(min, Math.min(1000, n)));
  const type = (raw: string) => {
    const t = raw.replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).replace(/[−–]/g, "-");
    if (!/^[+-]?\d{0,4}$/.test(t)) return;
    setText(t);
    if (/\d/.test(t)) put(Number(t));
  };
  return (
    <>
      <button type="button" className="sb2" aria-label={`أنقص ${plain ? "" : "نقاط "}${label}`} onClick={() => put(min === 0 && v <= 10 ? v - 1 : v > 5 ? Math.max(5, v - 5) : v <= -5 ? v - 5 : v - 1)}>
        −
      </button>
      <input
        dir="ltr"
        className="w-[56px] rounded-[12px] bg-transparent text-center text-[21px] font-bold"
        style={{ color: v < 0 ? "var(--red)" : v ? "var(--leaf)" : "var(--soft)" }}
        aria-label={plain ? label : `نقاط ${label}`}
        value={text ?? (v > 0 && !plain ? `+${v}` : String(v))}
        onFocus={(e) => e.target.select()}
        onChange={(e) => type(e.target.value)}
        onBlur={() => setText(null)}
      />
      <button type="button" className="sb2" aria-label={`زد ${plain ? "" : "نقاط "}${label}`} onClick={() => put(min === 0 && v < 10 ? v + 1 : v >= 5 ? v + 5 : v < -5 ? Math.min(-5, v + 5) : v + 1)}>
        +
      </button>
    </>
  );
}
