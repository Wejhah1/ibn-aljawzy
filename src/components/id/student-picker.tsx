"use client";

import { useMemo, useState } from "react";
import { circleStyle, sortCircles } from "@/lib/id/circles";
import { Icon, ShamsaSmall } from "./ui";
import { Chips } from "./controls";

export interface PickStudent {
  id: string;
  code: string;
  name: string;
  circleId: string | null;
  circle: string | null;
}

/** اختيار طالب أو أكثر من قائمة الحلقة أو بالبحث */
export function StudentPicker({
  students,
  selected,
  onToggle,
  onWhite,
}: {
  students: PickStudent[];
  selected: ReadonlySet<string>;
  onToggle: (id: string) => void;
  onWhite?: boolean;
}) {
  const circles = useMemo(() => {
    const m = new Map<string, string>();
    for (const s of students) if (s.circleId && s.circle) m.set(s.circleId, s.circle);
    return sortCircles([...m].map(([id, name]) => ({ id, name })));
  }, [students]);
  const first = students.find((s) => selected.has(s.id))?.circleId;
  const [circle, setCircle] = useState(first ?? circles[0]?.id ?? "");
  const [query, setQuery] = useState("");
  const q = query.trim();
  const shown = students.filter((s) => (q ? s.name.includes(q) || s.code.includes(q) : s.circleId === circle));
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-2.5">
      <label className="srch" style={onWhite ? { background: "var(--bg)" } : undefined}>
        <Icon name="بحث" size={20} />
        <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="ابحث باسم الطالب أو رقمه" />
      </label>
      {!q && circles.length > 1 && (
        <Chips
          label="الحلقة"
          onWhite={onWhite}
          value={circle}
          onChange={setCircle}
          items={circles.map((c) => {
            const s = circleStyle(c.name);
            return [
              c.id,
              <span key="x" className="flex items-center gap-1.5">
                <ShamsaSmall i={s.i} w={22} tone={c.id === circle ? "w" : "c"} />
                {s.short}
              </span>,
            ] as const;
          })}
        />
      )}
      <div className="tiles max-h-[46dvh] overflow-y-auto overscroll-contain">
        {shown.map((s) => {
          const on = selected.has(s.id);
          const c = circleStyle(s.circle);
          return (
            <button key={s.id} type="button" className="tile" aria-pressed={on} onClick={() => onToggle(s.id)} style={on ? { background: c.color, color: "#fff" } : onWhite ? { background: "var(--bg)" } : undefined}>
              {on ? (
                <span className="w-8 shrink-0">
                  <Icon name="صح" size={28} />
                </span>
              ) : (
                <ShamsaSmall i={c.i} w={32} />
              )}
              <span>{s.name}</span>
            </button>
          );
        })}
      </div>
      {!shown.length && <p className="text-center">لا يوجد طالب مطابق.</p>}
    </div>
  );
}
