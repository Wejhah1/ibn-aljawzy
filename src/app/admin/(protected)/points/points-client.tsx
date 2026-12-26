"use client";

import { useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import type { ManualPoint, PointRules } from "@/lib/points";
import { pointsBoards } from "@/lib/id/points-board";
import type { PointLog } from "@/lib/roster";
import { circleStyle, sortCircles, circleTitle } from "@/lib/id/circles";
import { balance, fmt, nPoints, nStudents, nStudentsA } from "@/lib/id/words";
import { Arch, Art, circleVars, Go, Head, Icon, Row, Shamsa, ShamsaSmall, Sq } from "@/components/id/ui";
import { BoardActions, BoardView } from "@/components/id/board";
import { Seg } from "@/components/id/controls";
import { HeadTools } from "@/components/layout/head-tools";
import { AwardSheet, type Award } from "@/components/points/award-sheet";
import type { AutoPointsSettings } from "../attendance/actions";
import { awardPointsAction, removePointTransactionsAction, type PointsResult } from "./actions";
import { LogRow } from "./log-row";
import { Rules } from "./rules";

export interface PointsStudent {
  id: string;
  code: string;
  name: string;
  circleId: string | null;
  circle: string | null;
  points: number;
}

/**
 * النقاط خطوة خطوة: الحلقة، ثم الطلاب، ثم كم ولماذا. كل شاشة تسأل سؤالًا واحدًا، وكل عملية قابلة للتراجع.
 * الشاشة في الرابط (circle أو tab) حتى يعمل زر الرجوع في الجوال.
 */
export function PointsClient({
  seasonId,
  season,
  students,
  log: initialLog,
  today: initialToday,
  rules,
  attendance,
  manual,
}: {
  seasonId: string;
  season: string;
  students: PointsStudent[];
  log: PointLog[];
  today: number;
  rules: PointRules;
  attendance: AutoPointsSettings;
  manual: ManualPoint[];
}) {
  const router = useRouter();
  const params = useSearchParams();
  const tab = params.get("tab");
  const circles = useMemo(() => {
    const m = new Map<string, { id: string; name: string; n: number }>();
    for (const s of students) if (s.circleId && s.circle) m.set(s.circleId, { id: s.circleId, name: s.circle, n: (m.get(s.circleId)?.n ?? 0) + 1 });
    return sortCircles([...m.values()]);
  }, [students]);
  const wanted = params.get("circle");
  const circle = wanted === "all" ? { id: "all", name: "كل الطلاب", n: students.length } : circles.find((c) => c.id === wanted);
  const [query, setQuery] = useState("");
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [asking, setAsking] = useState(false);
  const [kind, setKind] = useState<"all" | "manual" | "auto">("all");
  const [points, setPoints] = useState<Record<string, number>>(() => Object.fromEntries(students.map((s) => [s.id, s.points])));
  // حركات هذه الجلسة تُضاف فوق السجل القادم من الخادم
  const [mine, setMine] = useState<PointLog[]>([]);
  const [gone, setGone] = useState<Set<string>>(new Set());
  const pendingOps = useRef(new Map<string, number>());
  const depth = useRef(0);

  const byId = useMemo(() => new Map(students.map((s) => [s.id, s])), [students]);
  const style = circleStyle(circle?.name);
  const q = query.trim();
  const picking = !!circle || !!q;
  const shown = students.filter((s) => (q ? (s.name.includes(q) || s.code.includes(q)) && (!circle || circle.id === "all" || s.circleId === circle.id) : circle?.id === "all" || s.circleId === circle?.id));
  const log = [...mine, ...initialLog.filter((l) => !mine.some((m) => m.id === l.id))].filter((l) => !gone.has(l.id));
  const logShown = log.filter((l) => kind === "all" || l.manual === (kind === "manual"));
  const today = initialToday + mine.filter((l) => l.points > 0 && !gone.has(l.id) && !initialLog.some((x) => x.id === l.id)).reduce((a, l) => a + l.points, 0);

  const open = (search: string) => {
    depth.current++;
    window.history.pushState(null, "", `/admin/points${search}`);
    setQuery("");
    setSel(new Set());
    window.scrollTo(0, 0);
    if (search.includes("log")) router.refresh();
  };
  const back = () => {
    setQuery("");
    setSel(new Set());
    if (depth.current > 0) {
      depth.current--;
      window.history.back();
    } else window.history.replaceState(null, "", "/admin/points");
  };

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

  const give = async ({ points: v, reason }: Award) => {
    const ids = [...sel];
    setAsking(false);
    setSel(new Set());
    setQuery("");
    const res = await run(ids, v, () => awardPointsAction(ids, v, reason));
    if (res.error) {
      setSel(new Set(ids));
      return void toast.error("لم تُحفظ النقاط. تأكد من الاتصال ثم جرّب مرة أخرى");
    }
    const at = new Date().toISOString();
    const items = ids.map<PointLog>((id, k) => ({ id: res.transactionIds[k], studentId: id, points: v, reason, by: "أنت", at, manual: true }));
    setMine((m) => [...items, ...m]);
    toast.success(v < 0 ? `خُصم من ${nStudentsA(ids.length)} ${nPoints(v)}` : `أخذ ${nStudents(ids.length)} ${nPoints(v)}`, { action: { label: "تراجع", onClick: () => undo(items) } });
  };

  const toggle = (id: string) =>
    setSel((s) => {
      const n = new Set(s);
      if (!n.delete(id)) n.add(id);
      return n;
    });
  const all = shown.length > 0 && shown.every((s) => sel.has(s.id));

  if (tab === "log")
    return (
      <>
        <Head title="سجل النقاط" sub={`${fmt(today)} نقطة كسبها الطلاب اليوم`} onBack={back} actions={<HeadTools search={false} />} />
        <main className="pad">
          {log.some((l) => !l.manual) && (
            <div className="mb-3.5">
              <Seg items={[["all", "الكل"], ["manual", "منحها المشرفون"], ["auto", "تلقائية"]]} value={kind} onChange={setKind} label="نوع النقاط" />
            </div>
          )}
          {logShown.length ? (
            <div className="list">
              {logShown.map((l) => (
                <LogRow
                  key={l.id}
                  l={l}
                  name={byId.get(l.studentId)?.name ?? "طالب سابق"}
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
            <p className="wcard text-center">{log.length ? "لا حركات من هذا النوع." : "لم تُمنح نقاط بعد هذا الموسم."}</p>
          )}
        </main>
      </>
    );
  if (tab === "rules")
    return (
      <>
        <Head title="قائمة النقاط" sub="ما يُحسب وحده، وما يمنحه المشرفون" onBack={back} actions={<HeadTools search={false} />} />
        <main className="pad">
          <Rules seasonId={seasonId} rules={rules} attendance={attendance} manual={manual} onPaper={() => open("?tab=paper")} />
        </main>
      </>
    );
  if (tab === "paper") {
    const boards = pointsBoards({ season, rules, attendance, manual });
    return (
      <>
        <Head title="ورقة النقاط" sub="للطباعة والتعليق في المسجد" onBack={back} actions={<HeadTools search={false} />} />
        <main className="pad">
          <div className="mx-auto grid w-full max-w-[794px] gap-4">
            {boards.length ? (
              <>
                <BoardActions boards={boards} name="قائمة النقاط" />
                {boards.map((b, k) => (
                  <BoardView key={k} board={b} className="rounded-[14px] bg-white shadow-[0_0_0_1px_var(--line)]" />
                ))}
              </>
            ) : (
              <p className="wcard text-center">كل القيم صفر. ضع قيم النقاط أولًا ثم ارجع هنا.</p>
            )}
          </div>
        </main>
      </>
    );
  }

  return (
    <div className="flex flex-1 flex-col" style={circle ? circleVars(style) : undefined}>
      <Head
        title={circle ? (circle.id === "all" ? "كل الطلاب" : circleTitle(style.short)) : "النقاط"}
        sub={picking ? "من يستحق النقاط؟" : "اختر الحلقة"}
        i={circle ? style.i : -1}
        onBack={circle ? back : undefined}
        actions={<HeadTools search={false} />}
      />
      <main className="pad">
        <label className="srch">
          <Icon name="بحث" size={20} />
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="ابحث باسم الطالب أو رقمه" enterKeyHint="search" />
        </label>

        {!picking && (
          <>
            <div className="mgrid mt-4">
              {circles.map((c) => {
                const s = circleStyle(c.name);
                return (
                  <button key={c.id} type="button" onClick={() => open(`?circle=${c.id}`)}>
                    <Arch w={104} h={128} color={s.color} />
                    <Shamsa i={s.i} w={44} tone="w" style={{ marginBottom: 6 }} />
                    <span>{s.short}</span>
                    <small>{nStudents(c.n)}</small>
                  </button>
                );
              })}
              <button type="button" className="dn" onClick={() => open("?circle=all")}>
                <Arch w={104} h={128} color="#C3DAC6" />
                <Shamsa i={-1} w={44} style={{ marginBottom: 6 }} />
                <span>الكل</span>
                <small>{nStudents(students.length)}</small>
              </button>
            </div>
            <div className="list mt-5">
              <Row start={<Art k="COIN" w={44} />} title={`${fmt(today)} نقطة اليوم`} sub="السجل: لمن، ولماذا، ومن منحها" onClick={() => open("?tab=log")} end={<Go />} />
              <Row start={<Sq icon="إعدادات" />} title="قائمة النقاط" sub="القيم التلقائية واليدوية، وورقتها للطباعة" onClick={() => open("?tab=rules")} end={<Go />} />
            </div>
          </>
        )}

        {picking && (
          <>
            <div className="my-1.5 flex items-center justify-between">
              <b>{nStudents(shown.length)}</b>
              {shown.length > 1 && (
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
                  {all ? "ألغِ اختيار الكل" : "اختر الكل"}
                </button>
              )}
            </div>
            {shown.length ? (
              <div className="list">
                {shown.map((s) => {
                  const on = sel.has(s.id);
                  return (
                    <button key={s.id} type="button" className="li" aria-pressed={on} onClick={() => toggle(s.id)} style={on ? { background: "var(--l)" } : undefined}>
                      <ShamsaSmall i={circleStyle(s.circle).i} w={34} />
                      <span className="x">
                        <b>{s.name}</b>
                        <small>{balance(points[s.id] ?? 0)}</small>
                      </span>
                      <span className="ck" data-on={on || undefined}>
                        {on && <Icon name="صح" size={20} />}
                      </span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <p className="wcard text-center">لا يوجد طالب مطابق.</p>
            )}
            {sel.size > 0 && (
              <div className="footb">
                <button type="button" className="btn g" style={{ minHeight: 56, fontSize: 18 }} onClick={() => setAsking(true)}>
                  <Art k="COIN" w={28} />
                  نقاط {nStudentsA(sel.size)}
                </button>
                <button type="button" className="btn s flex-none!" onClick={() => setSel(new Set())}>
                  إلغاء
                </button>
              </div>
            )}
          </>
        )}
      </main>
      {asking && <AwardSheet who={sel.size === 1 ? byId.get([...sel][0])?.name : nStudents(sel.size)} onGive={give} onClose={() => setAsking(false)} />}
    </div>
  );
}
