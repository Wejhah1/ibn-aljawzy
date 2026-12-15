"use client";

import { useMemo, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { motion } from "framer-motion";
import { toast } from "sonner";
import { Search, Check, Plus, Minus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FilterSelect } from "@/components/ui/filter-select";
import { GroupTag } from "@/components/ui/tags";
import { POINT_AMOUNTS, POINT_REASONS_MINUS, POINT_REASONS_PLUS } from "@/lib/points";
import { awardPointsAction, removePointTransactionsAction, type PointsResult } from "./actions";

export interface PointsRow {
  studentId: string;
  code: string;
  fullName: string;
  circleId: string | null;
  groupId: string | null;
  circleName: string | null;
  groupName: string | null;
  groupColor: string | null;
  points: number;
}

/**
 * رصد النقاط في الميدان: اختر القيمة والسبب مرة واحدة، ثم اضغط زر الطالب مباشرة،
 * أو حدّد عدة طلاب بالضغط على أسمائهم وامنحهم دفعة واحدة. كل عملية قابلة للتراجع.
 */
export function PointsClient({
  seasonName,
  rows: initialRows,
  circles,
  groups,
  initialCircle,
  initialGroup,
}: {
  seasonName: string;
  rows: PointsRow[];
  circles: { id: string; name: string }[];
  groups: { id: string; name: string }[];
  initialCircle: string;
  initialGroup: string;
}) {
  const pathname = usePathname();
  const [circleFilter, setCircleFilter] = useState(initialCircle);
  const [groupFilter, setGroupFilter] = useState(initialGroup);
  const [query, setQuery] = useState("");
  const [amount, setAmount] = useState<number>(POINT_AMOUNTS[2]);
  const [deduct, setDeduct] = useState(false);
  const [reason, setReason] = useState<string | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [points, setPoints] = useState<Record<string, number>>(() =>
    Object.fromEntries(initialRows.map((r) => [r.studentId, r.points]))
  );
  // عدد العمليات الجارية لكل طالب: لا نأخذ مجموع الخادم إلا بعد انتهاء آخر عملية،
  // حتى لا يقفز الرقم للخلف أثناء الضغط المتتابع.
  const pendingOps = useRef(new Map<string, number>());

  const value = deduct ? -amount : amount;
  const reasons = deduct ? POINT_REASONS_MINUS : POINT_REASONS_PLUS;

  const applyFilter = (circle: string, group: string) => {
    setCircleFilter(circle);
    setGroupFilter(group);
    setSelected(new Set());
    const params = new URLSearchParams();
    if (circle) params.set("circle", circle);
    if (group) params.set("group", group);
    const qs = params.toString();
    window.history.replaceState(null, "", qs ? `${pathname}?${qs}` : pathname);
  };

  const rows = useMemo(() => {
    const q = query.trim();
    return initialRows.filter(
      (r) =>
        (!circleFilter || r.circleId === circleFilter) &&
        (!groupFilter || r.groupId === groupFilter) &&
        (!q || r.fullName.includes(q) || r.code.includes(q))
    );
  }, [initialRows, circleFilter, groupFilter, query]);

  const nameOf = (id: string) => initialRows.find((r) => r.studentId === id)?.fullName ?? "";

  // تحديث متفائل فوري، ثم مزامنة مع مجموع الخادم أو التراجع عند الفشل
  const run = async (ids: string[], delta: number, request: () => Promise<PointsResult>) => {
    setPoints((prev) => {
      const next = { ...prev };
      for (const id of ids) next[id] = (next[id] ?? 0) + delta;
      return next;
    });
    for (const id of ids) pendingOps.current.set(id, (pendingOps.current.get(id) ?? 0) + 1);
    const res = await request().catch(() => ({ error: "network", transactionIds: [], totals: {} }) as PointsResult);
    const settled: string[] = [];
    for (const id of ids) {
      const left = (pendingOps.current.get(id) ?? 1) - 1;
      if (left <= 0) {
        pendingOps.current.delete(id);
        settled.push(id);
      } else pendingOps.current.set(id, left);
    }
    setPoints((prev) => {
      const next = { ...prev };
      if (res.error) for (const id of ids) next[id] = (next[id] ?? 0) - delta;
      else for (const id of settled) if (res.totals[id] !== undefined) next[id] = res.totals[id];
      return next;
    });
    return res;
  };

  const award = async (ids: string[]) => {
    if (ids.length === 0) return;
    navigator.vibrate?.(10);
    const v = value;
    const r = reason ?? undefined;
    const res = await run(ids, v, () => awardPointsAction(ids, v, r));
    if (res.error) {
      toast.error("تعذّر حفظ النقاط — تحقق من الشبكة وحاول مجدداً", { id: "points" });
      return;
    }
    const who = ids.length === 1 ? nameOf(ids[0]).split(" ")[0] : `${ids.length} طلاب`;
    const label = `\u200E${v > 0 ? "+" : ""}${v} لـ ${who}${r ? ` · ${r}` : ""}`;
    toast.success(label, {
      id: "points",
      action: {
        label: "تراجع",
        onClick: async () => {
          const undo = await run(ids, -v, () => removePointTransactionsAction(res.transactionIds));
          toast[undo.error ? "error" : "success"](undo.error ? "تعذّر التراجع" : "تم التراجع", { id: "points" });
        },
      },
    });
  };

  const toggle = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const allSelected = rows.length > 0 && rows.every((r) => selected.has(r.studentId));
  const valueLabel = `\u200E${value > 0 ? "+" : "−"}${Math.abs(value)}`;

  return (
    <main className="p-(--space-4) md:p-(--space-8) max-w-[760px] mx-auto pb-[190px] md:pb-24">
      <div className="hidden md:block mb-(--space-6)">
        <h1 className="text-[22px] leading-[30px] font-bold text-ink">رصد النقاط</h1>
        <p className="text-sm text-ink-muted mt-1">{seasonName}</p>
      </div>

      <div className="grid grid-cols-2 gap-(--space-2) mb-(--space-3)">
        <FilterSelect label="الحلقة" value={circleFilter} onChange={(v) => applyFilter(v, groupFilter)} allLabel="كل الحلقات" options={circles} />
        <FilterSelect label="المجموعة" value={groupFilter} onChange={(v) => applyFilter(circleFilter, v)} allLabel="كل المجموعات" options={groups} />
      </div>

      <div className="relative mb-(--space-3)">
        <Search size={16} className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-faint" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="ابحث باسم الطالب أو رقمه"
          enterKeyHint="search"
          className="w-full h-11 rounded-(--radius-sm) border border-line bg-surface-raised pr-9 pl-3 text-base md:text-sm text-ink placeholder:text-ink-faint"
        />
      </div>

      {/* القيمة والسبب: تُختار مرة واحدة وتبقى ظاهرة أثناء التمرير */}
      <div className="sticky top-[calc(env(safe-area-inset-top)+56px)] md:top-0 z-20 -mx-(--space-4) md:mx-0 mb-(--space-3) px-(--space-4) py-(--space-2) bg-surface/95 backdrop-blur-sm md:rounded-(--radius-md) md:border md:border-line md:bg-surface-raised">
        <div className="grid grid-cols-[48px_repeat(4,1fr)] gap-(--space-2)">
          <button
            type="button"
            onClick={() => {
              setDeduct((d) => !d);
              setReason(null);
            }}
            aria-pressed={deduct}
            aria-label={deduct ? "وضع الخصم" : "وضع الإضافة"}
            className={`h-11 rounded-(--radius-sm) border-bold flex items-center justify-center transition-colors ${
              deduct ? "bg-danger text-on-danger border-line-strong" : "bg-brand-soft text-brand-hover border-line-strong"
            }`}
          >
            {deduct ? <Minus size={18} /> : <Plus size={18} />}
          </button>
          {POINT_AMOUNTS.map((a) => {
            const active = amount === a;
            return (
              <button
                key={a}
                type="button"
                onClick={() => setAmount(a)}
                aria-pressed={active}
                className={`h-11 rounded-(--radius-sm) text-base font-bold tabular-nums transition-colors ${
                  active
                    ? deduct
                      ? "bg-danger text-on-danger border-bold border-line-strong"
                      : "bg-brand text-on-brand border-bold border-line-strong"
                    : "border border-line bg-surface-raised text-ink"
                }`}
              >
                {a}
              </button>
            );
          })}
        </div>
        <div className="flex gap-1.5 mt-(--space-2) overflow-x-auto no-scrollbar">
          {reasons.map((r) => {
            const active = reason === r;
            return (
              <button
                key={r}
                type="button"
                onClick={() => setReason(active ? null : r)}
                aria-pressed={active}
                className={`shrink-0 h-8 px-3 rounded-full text-[13px] font-semibold transition-colors ${
                  active ? "bg-ink text-surface" : "border border-line bg-surface-raised text-ink-muted"
                }`}
              >
                {r}
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex items-center justify-between mb-(--space-2) px-1 text-[13px]">
        <span className="text-ink-muted">{rows.length} طالب</span>
        {rows.length > 0 && (
          <button
            type="button"
            onClick={() => setSelected(allSelected ? new Set() : new Set(rows.map((r) => r.studentId)))}
            className="font-semibold text-brand h-8"
          >
            {allSelected ? "إلغاء التحديد" : "تحديد الكل"}
          </button>
        )}
      </div>

      {rows.length === 0 ? (
        <p className="text-center text-sm text-ink-muted py-(--space-8)">لا يوجد طالب مطابق.</p>
      ) : (
        <ul className="rounded-(--radius-md) border border-line bg-surface-raised divide-y divide-line overflow-hidden">
          {rows.map((r) => {
            const isSelected = selected.has(r.studentId);
            const total = points[r.studentId] ?? 0;
            return (
              <li key={r.studentId} className={`flex items-center gap-(--space-2) pe-(--space-2) transition-colors ${isSelected ? "bg-brand-soft" : ""}`}>
                <button
                  type="button"
                  onClick={() => toggle(r.studentId)}
                  aria-pressed={isSelected}
                  className="flex flex-1 min-w-0 items-center gap-(--space-3) ps-(--space-3) py-(--space-2) min-h-[56px] text-right"
                >
                  <span
                    className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 transition-colors ${
                      isSelected ? "bg-brand border-brand text-on-brand" : "border-line"
                    }`}
                  >
                    {isSelected && <Check size={12} strokeWidth={3} />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[15px] leading-[22px] font-semibold text-ink break-words">{r.fullName}</span>
                    {(r.groupName || (!circleFilter && r.circleName)) && (
                      <span className="mt-0.5 flex items-center gap-1.5 text-[12px] text-ink-muted">
                        {r.groupName && <GroupTag name={r.groupName} token={r.groupColor} className="h-5 px-2 text-[11px]" />}
                        {!circleFilter && r.circleName && <span className="truncate">{r.circleName}</span>}
                      </span>
                    )}
                  </span>
                  <motion.span
                    key={total}
                    initial={{ scale: 1.3 }}
                    animate={{ scale: 1 }}
                    transition={{ duration: 0.25, ease: [0.2, 0, 0, 1] }}
                    className="shrink-0 text-[15px] font-bold text-ink tabular-nums"
                  >
                    {total}
                  </motion.span>
                </button>
                <button
                  type="button"
                  onClick={() => award([r.studentId])}
                  aria-label={`${valueLabel} لـ ${r.fullName}`}
                  className={`h-11 w-14 shrink-0 rounded-(--radius-sm) border-bold border-line-strong text-[15px] font-bold tabular-nums active:scale-[0.95] transition-transform ${
                    deduct ? "bg-danger-soft text-danger" : "bg-brand-soft text-brand-hover"
                  }`}
                >
                  {valueLabel}
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {selected.size > 0 && (
        <div className="print:hidden fixed inset-x-0 z-30 bottom-[calc(64px+env(safe-area-inset-bottom))] border-t border-line bg-surface-raised px-(--space-4) py-(--space-3) md:sticky md:bottom-(--space-4) md:mt-(--space-4) md:rounded-(--radius-md) md:border md:shadow-brutal-sm">
          <div className="max-w-[760px] mx-auto flex gap-(--space-3)">
            <Button variant="secondary" onClick={() => setSelected(new Set())}>
              إلغاء
            </Button>
            <Button
              variant={deduct ? "danger" : "primary"}
              className="flex-1"
              onClick={() => {
                award([...selected]);
                setSelected(new Set());
              }}
            >
              {valueLabel} لـ {selected.size} {selected.size === 1 ? "طالب" : "طلاب"}
            </Button>
          </div>
        </div>
      )}
    </main>
  );
}
