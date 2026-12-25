"use client";

import { useEffect, useRef, type ReactNode } from "react";

export function Seg<T extends string | number>({ items, value, onChange, label }: { items: readonly (readonly [T, ReactNode])[]; value: T; onChange: (v: T) => void; label?: string }) {
  return (
    <div className="seg" role="group" aria-label={label}>
      {items.map(([k, t]) => (
        <button key={k} type="button" aria-pressed={k === value} onClick={() => onChange(k)}>
          {t}
        </button>
      ))}
    </div>
  );
}

export function Chips<T extends string | number>({
  items,
  value,
  onChange,
  onWhite,
  label,
}: {
  items: readonly (readonly [T, ReactNode])[];
  value: T | null;
  onChange: (v: T) => void;
  /** الشرائح فوق خلفية بيضاء */
  onWhite?: boolean;
  label?: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  // المختار يبقى ظاهرًا في الجوال
  useEffect(() => {
    const el = box.current?.querySelector<HTMLElement>("[aria-pressed=true]");
    const b = box.current;
    if (!el || !b) return;
    const a = b.getBoundingClientRect();
    const r = el.getBoundingClientRect();
    if (r.left < a.left + 18) b.scrollLeft -= a.left + 18 - r.left;
    else if (r.right > a.right - 18) b.scrollLeft += r.right - a.right + 18;
  }, [value]);
  return (
    <div className="chips" ref={box} role="group" aria-label={label}>
      {items.map(([k, t]) => (
        <button key={k} type="button" className="chip" aria-pressed={k === value} style={onWhite && k !== value ? { background: "var(--bg)" } : undefined} onClick={() => onChange(k)}>
          {t}
        </button>
      ))}
    </div>
  );
}

export function Switch({ on, onChange, label, disabled }: { on: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean }) {
  return <button type="button" className="sw" role="switch" aria-checked={on} aria-label={label} disabled={disabled} onClick={() => onChange(!on)} />;
}

/** نافذة تطلع من أسفل الجوال، وفي وسط الشاشة على الكمبيوتر */
export function Sheet({ onClose, children, label, maxWidth }: { onClose: () => void; children: ReactNode; label: string; maxWidth?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    ref.current?.focus({ preventScroll: true });
    const key = (e: KeyboardEvent) => e.key === "Escape" && close.current();
    document.addEventListener("keydown", key);
    const o = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", key);
      document.body.style.overflow = o;
      before?.focus?.({ preventScroll: true });
    };
  }, []);
  return (
    <div className="shade id-page print:hidden" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="sheet outline-none" role="dialog" aria-modal="true" aria-label={label} tabIndex={-1} ref={ref} style={{ maxWidth }}>
        {children}
      </div>
    </div>
  );
}
