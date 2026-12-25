"use client";

import { useMemo, useRef, useState, type CSSProperties } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { POINT_AMOUNTS, POINT_AMOUNTS_MINUS, POINT_REASONS_MINUS, POINT_REASONS_PLUS, type PointRules } from "@/lib/points";
import type { PointLog } from "@/lib/roster";
import { circleStyle, sortCircles } from "@/lib/id/circles";
import { LEVELS } from "@/lib/id/levels";
import { fmt, nPoints, nStudents, nStudentsA } from "@/lib/id/words";
import type { IconName } from "@/lib/id/icons";
import { Art, Head, Icon, ShamsaSmall, Sq } from "@/components/id/ui";
import { Chips, Seg, Switch } from "@/components/id/controls";
import { HeadTools } from "@/components/layout/head-tools";
import { saveAutoPointsSettingsAction, type AutoPointsSettings } from "../attendance/actions";
import { awardPointsAction, removePointTransactionsAction, savePointRulesAction, type PointsResult } from "./actions";
import { LogRow } from "./log-row";

export interface PointsStudent {
  id: string;
  code: string;
  name: string;
  circleId: string | null;
  circle: string | null;
  points: number;
}

/**
 * رصد النقاط: اختر الطلاب، ثم الكم والسبب، ثم زر واحد. كل عملية قابلة للتراجع.
 */
export function PointsClient({
  seasonId,
  students,
  log: initialLog,
  today: initialToday,
  rules,
  attendance,
  initialCircle,
  initialTab,
}: {
  seasonId: string;
  students: PointsStudent[];
  log: PointLog[];
  today: number;
  rules: PointRules;
  attendance: AutoPointsSettings;
  initialCircle: string;
  initialTab: 0 | 1 | 2;
}) {
  const router = useRouter();
  const circles = useMemo(() => {
    const m = new Map<string, string>();
    for (const s of students) if (s.circleId && s.circle) m.set(s.circleId, s.circle);
    return sortCircles([...m].map(([id, name]) => ({ id, name })));
  }, [students]);
  const [tab, setTab] = useState<0 | 1 | 2>(initialTab);
  const [circle, setCircle] = useState(initialCircle || circles[0]?.id || "");
  const [query, setQuery] = useState("");
  const [amount, setAmount] = useState(5);
  const [neg, setNeg] = useState(false);
  const [why, setWhy] = useState<string>(POINT_REASONS_PLUS[0]);
  const [own, setOwn] = useState("");
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [points, setPoints] = useState<Record<string, number>>(() => Object.fromEntries(students.map((s) => [s.id, s.points])));
  // حركات هذه الجلسة تُضاف فوق السجل القادم من الخادم
  const [mine, setMine] = useState<PointLog[]>([]);
  const [gone, setGone] = useState<Set<string>>(new Set());
  const pendingOps = useRef(new Map<string, number>());

  const nameOf = useMemo(() => new Map(students.map((s) => [s.id, s.name])), [students]);
  const style = circleStyle(circles.find((c) => c.id === circle)?.name);
  const q = query.trim();
  const shown = students.filter((s) => (q ? s.name.includes(q) || s.code.includes(q) : circle === "all" || s.circleId === circle));
  const log = [...mine, ...initialLog.filter((l) => !mine.some((m) => m.id === l.id))].filter((l) => !gone.has(l.id));
  const today = initialToday + mine.filter((l) => l.points > 0 && !gone.has(l.id) && !initialLog.some((x) => x.id === l.id)).reduce((a, l) => a + l.points, 0);

  // تحديث فوري، ثم مزامنة مع مجموع الخادم، أو تراجع عند الفشل. لا نأخذ مجموع الخادم إلا بعد
  // آخر عملية للطالب حتى لا يقفز الرقم للخلف أثناء الضغط المتتابع.
  const run = async (ids: string[], delta: number, request: () => Promise<PointsResult>) => {
    setPoints((p) => ({ ...p, ...Object.fromEntries(ids.map((id) => [id, (p[id] ?? 0) + delta])) }));
    for (const id of ids) pendingOps.current.set(id, (pendingOps.current.get(id) ?? 0) + 1);
    const res = await request().catch(() => ({ error: "network", transactionIds: [], totals: {} }) as PointsResult);
    const settled = ids.filter((id) => {
      const left = (pendingOps.current.get(id) ?? 1) - 1;
      if (left > 0) pendingOps.current.set(id, left);
      else pendingOps.current.delete(id);
      return left <= 0;
    });
    setPoints((p) => {
      const next = { ...p };
      if (res.error) for (const id of ids) next[id] = (next[id] ?? 0) - delta;
      else for (const id of settled) if (res.totals[id] !== undefined) next[id] = res.totals[id];
      return next;
    });
    return res;
  };

  const undo = async (items: PointLog[]) => {
    const ids = items.map((l) => l.studentId);
    const res = await run(ids, -items[0].points, () => removePointTransactionsAction(items.map((l) => l.id)));
    if (res.error) return void toast.error("تعذّر التراجع، جرّب مرة أخرى");
    setGone((g) => new Set([...g, ...items.map((l) => l.id)]));
    toast("تراجعنا عن النقاط");
  };

  const give = async () => {
    const ids = [...sel];
    const reason = (own.trim() || why).slice(0, 80);
    const v = neg ? -amount : amount;
    setSel(new Set());
    const res = await run(ids, v, () => awardPointsAction(ids, v, reason));
    if (res.error) {
      setSel(new Set(ids));
      return void toast.error("لم تُحفظ النقاط. تأكد من الاتصال ثم جرّب مرة أخرى");
    }
    const at = new Date().toISOString();
    const items = ids.map<PointLog>((id, k) => ({ id: res.transactionIds[k], studentId: id, points: v, reason, by: "أنت", at, manual: true }));
    setMine((m) => [...items, ...m]);
    setOwn("");
    toast.success(neg ? `خُصم من ${nStudentsA(ids.length)} ${nPoints(v)}` : `أخذ ${nStudents(ids.length)} ${nPoints(v)}`, { action: { label: "تراجع", onClick: () => undo(items) } });
  };

  const flipNeg = (v: boolean) => {
    setNeg(v);
    setWhy((v ? POINT_REASONS_MINUS : POINT_REASONS_PLUS)[0]);
    if (v && amount > 10) setAmount(5);
  };
  const toggle = (id: string) =>
    setSel((s) => {
      const n = new Set(s);
      if (!n.delete(id)) n.add(id);
      return n;
    });
  const all = shown.length > 0 && shown.every((s) => sel.has(s.id));
  const go = (k: 0 | 1 | 2) => {
    setTab(k);
    window.history.replaceState(null, "", `/admin/points${["", "?tab=log", "?tab=rules"][k]}`);
    if (k === 1) router.refresh();
  };

  return (
    <div className="flex flex-1 flex-col" style={tab === 0 ? ({ "--c": style.color, "--l": style.tint } as CSSProperties) : undefined}>
      <Head title="النقاط" sub={["اختر الطلاب، ثم الكم والسبب", "كل نقطة: لمن، ولماذا، ومن منحها", "نقاط يكسبها الطالب وحده"][tab]} i={tab === 0 ? style.i : -1} actions={<HeadTools />} />
      <main className="pad">
        <Seg items={[[0, "امنح"], [1, "السجل"], [2, "كيف تُكسب؟"]] as const} value={tab} onChange={go} label="أقسام النقاط" />
        {tab === 0 && (
          <div className="mt-4">
            <Chips
              label="الحلقة"
              value={q ? null : circle}
              onChange={(v) => {
                setCircle(v);
                setQuery("");
                setSel(new Set());
              }}
              items={[
                ...circles.map((c) => {
                  const s = circleStyle(c.name);
                  return [
                    c.id,
                    <span key="x" className="flex items-center gap-1.5">
                      <ShamsaSmall i={s.i} w={22} tone={c.id === circle && !q ? "w" : "c"} />
                      {s.short}
                    </span>,
                  ] as const;
                }),
                ["all", "الكل"] as const,
              ]}
            />
            <label className="srch mt-3">
              <Icon name="بحث" size={20} />
              <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="ابحث باسم الطالب أو رقمه" enterKeyHint="search" />
            </label>
            <div className="my-2 flex items-center justify-between">
              <b>{sel.size ? `اخترت ${nStudentsA(sel.size)}` : nStudents(shown.length)}</b>
              <button
                type="button"
                className="lnk"
                onClick={() =>
                  setSel((s) => {
                    const n = new Set(s);
                    for (const x of shown) if (all) n.delete(x.id); else n.add(x.id);
                    return n;
                  })
                }
              >
                {all ? "ألغِ الاختيار" : q ? "اختر النتائج كلها" : "الحلقة كلها"}
              </button>
            </div>
            <div className="tiles">
              {shown.map((s) => {
                const on = sel.has(s.id);
                const c = circleStyle(s.circle);
                return (
                  <button key={s.id} type="button" className="tile" aria-pressed={on} onClick={() => toggle(s.id)} style={on ? { background: c.color, color: "#fff" } : undefined}>
                    {on ? (
                      <span className="w-8 shrink-0">
                        <Icon name="صح" size={28} />
                      </span>
                    ) : (
                      <ShamsaSmall i={c.i} w={32} />
                    )}
                    <span>
                      {s.name}
                      <small>{fmt(points[s.id] ?? 0)} نقطة</small>
                    </span>
                  </button>
                );
              })}
            </div>
            {shown.length === 0 && <p className="wcard text-center">لا يوجد طالب مطابق.</p>}
            <div className="footb flex-wrap rounded-t-[24px]">
              <div className="flex w-full gap-2.5">
                <div className="pm" role="group" aria-label="منح أو خصم">
                  <button type="button" aria-pressed={!neg} onClick={() => flipNeg(false)}>
                    منح
                  </button>
                  <button type="button" aria-pressed={neg} onClick={() => flipNeg(true)}>
                    خصم
                  </button>
                </div>
                <div className={`am flex-1 ${neg ? "neg" : ""}`} role="group" aria-label="عدد النقاط">
                  {(neg ? POINT_AMOUNTS_MINUS : POINT_AMOUNTS).map((v) => (
                    <button key={v} type="button" aria-pressed={amount === v} onClick={() => setAmount(v)}>
                      {v}
                    </button>
                  ))}
                </div>
              </div>
              <div className="chips m-0! w-full p-0!" role="group" aria-label="السبب">
                {(neg ? POINT_REASONS_MINUS : POINT_REASONS_PLUS).map((t) => (
                  <button
                    key={t}
                    type="button"
                    className="chip"
                    style={why === t && !own.trim() ? undefined : { background: "var(--bg)" }}
                    aria-pressed={why === t && !own.trim()}
                    onClick={() => {
                      setWhy(t);
                      setOwn("");
                    }}
                  >
                    {t}
                  </button>
                ))}
                <input value={own} onChange={(e) => setOwn(e.target.value)} maxLength={80} placeholder="سبب آخر" aria-label="سبب آخر" className="min-h-11 w-[150px] shrink-0 rounded-full border-2 border-line-strong bg-white px-4 text-base" />
              </div>
              <button type="button" className={`btn w basis-full! ${neg ? "" : "g"}`} style={{ minHeight: 56, fontSize: 18, ...(neg ? { background: "var(--red)" } : {}) }} disabled={!sel.size} onClick={give}>
                <Art k="COIN" w={28} />
                {sel.size ? `${neg ? "اخصم من" : "امنح"} ${nStudentsA(sel.size)} ${nPoints(amount)}` : "اختر طالبًا أو أكثر"}
              </button>
            </div>
          </div>
        )}
        {tab === 1 && (
          <div className="mt-4">
            <div className="coin mb-3.5">
              <div className="bgs">
                <Art k="SH2" w={260} />
              </div>
              <div className="flex items-center gap-3.5">
                <Art k="COIN" w={60} />
                <span className="leading-snug">
                  <b className="text-[32px]" style={{ color: "var(--gold)" }}>
                    {fmt(today)}
                  </b>
                  <br />
                  نقطة كسبها الطلاب اليوم
                </span>
              </div>
            </div>
            {log.length ? (
              <div className="list">
                {log.map((l) => (
                  <LogRow
                    key={l.id}
                    l={l}
                    name={nameOf.get(l.studentId) ?? "طالب سابق"}
                    end={
                      l.manual && (
                        <button type="button" className="lnk" onClick={() => undo([l])}>
                          تراجع
                        </button>
                      )
                    }
                  />
                ))}
              </div>
            ) : (
              <p className="wcard text-center">لم تُمنح نقاط بعد هذا الفصل.</p>
            )}
          </div>
        )}
        {tab === 2 && <Rules seasonId={seasonId} rules={rules} attendance={attendance} />}
      </main>
    </div>
  );
}

function Rules({ seasonId, rules: r0, attendance: a0 }: { seasonId: string; rules: PointRules; attendance: AutoPointsSettings }) {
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
    ["ختمة", "إتمام جزء واختباره", r.juz, (v) => setR({ ...r, juz: v })],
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
    <div className="mt-4">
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
          const step = t.startsWith("إتمام") ? 10 : v > 5 ? 5 : 1;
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
              <button type="button" className="sb2" aria-label={`زد نقاط ${t}`} onClick={() => put(v + (v >= 5 ? Math.max(5, step) : 1))}>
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
