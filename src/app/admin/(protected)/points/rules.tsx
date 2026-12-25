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
    setA({ ...a, isEnabled: v, pointsPresent: a.pointsPresent || 5 });
    setDirty(true);
  };
  const rows: [IconName, string, number, (v: number) => void][] = [
    ["حاضر", "حضور في الوقت", a.pointsPresent, (v) => setA({ ...a, pointsPresent: v })],
    ["متأخر", "حضور متأخر", a.pointsLate, (v) => setA({ ...a, pointsLate: v })],
    ["حفظ", "حفظ اليوم", r.hifz, (v) => setR({ ...r, hifz: v })],
    ["مراجعة", "مراجعة اليوم", r.murajaa, (v) => setR({ ...r, murajaa: v })],
    ["تسميع", "زيادة من سمّع «ممتاز»", r.best, (v) => setR({ ...r, best: v })],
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
      <fieldset disabled={!on} className="list" style={on ? undefined : { opacity: 0.5 }}>
        {rows.map(([ic, t, v, set]) => {
          const step = v > 5 ? 5 : 1;
          const put = (n: number) => {
            set(Math.max(0, n));
            setDirty(true);
          };
          return (
            <div key={t} className="li">
              <Sq icon={ic} />
              <span className="x">
                <b>{t}</b>
              </span>
              <button type="button" className="sb2" aria-label={`أنقص نقاط ${t}`} onClick={() => put(v - (v > 5 ? step : 1))}>
                −
              </button>
              <b className="w-[52px] text-center text-[21px]" dir="ltr">
                +{v}
              </b>
              <button type="button" className="sb2" aria-label={`زد نقاط ${t}`} onClick={() => put(v + (v >= 5 ? 5 : 1))}>
                +
              </button>
            </div>
          );
        })}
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
