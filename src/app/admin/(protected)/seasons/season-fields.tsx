"use client";

import { hijriFull } from "@/lib/date";

export interface SeasonValues {
  name: string;
  start: string;
  end: string;
  off: number[];
}
const DAYS = ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];

/** عدد أيام الدراسة في الفترة، أو 0 إن لم تكن صالحة */
export function studyDays({ start, end, off }: SeasonValues) {
  const a = Date.parse(`${start}T12:00:00Z`);
  const b = Date.parse(`${end}T12:00:00Z`);
  if (!(b > a) || b - a > 400 * 86_400_000) return 0;
  let n = 0;
  for (let t = a; t <= b; t += 86_400_000) if (!off.includes(new Date(t).getUTCDay())) n++;
  return n;
}

export function SeasonFields({ v, set, hint }: { v: SeasonValues; set: (v: SeasonValues) => void; hint?: string }) {
  return (
    <>
      <label className="fld">
        اسم الموسم
        <input value={v.name} placeholder={hint} onChange={(e) => set({ ...v, name: e.target.value })} />
      </label>
      {(
        [
          ["start", "أول يوم"],
          ["end", "آخر يوم"],
        ] as const
      ).map(([k, label]) => (
        <label key={k} className="fld">
          {label}
          <input type="date" value={v[k]} min={k === "end" ? v.start || undefined : undefined} onChange={(e) => set({ ...v, [k]: e.target.value })} />
          {v[k] && (
            <small className="mt-1 block" style={{ color: "var(--soft)" }}>
              {hijriFull(v[k])}
            </small>
          )}
        </label>
      ))}
      <fieldset>
        <legend className="mb-2 text-[15px] font-medium">إجازة كل أسبوع</legend>
        <div className="flex flex-wrap gap-2">
          {DAYS.map((d, i) => (
            <button key={d} type="button" className="chip" style={v.off.includes(i) ? undefined : { background: "var(--bg)" }} aria-pressed={v.off.includes(i)} onClick={() => set({ ...v, off: v.off.includes(i) ? v.off.filter((x) => x !== i) : [...v.off, i] })}>
              {d}
            </button>
          ))}
        </div>
      </fieldset>
    </>
  );
}
