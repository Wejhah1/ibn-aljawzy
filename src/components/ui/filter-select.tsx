"use client";

import { ChevronDown } from "lucide-react";

/** قائمة تصفية مدمجة (الحلقة/المجموعة) بنفس ارتفاع حقول اللمس (44px). */
export function FilterSelect({
  label,
  value,
  onChange,
  allLabel,
  options,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  allLabel: string;
  options: { id: string; name: string }[];
}) {
  return (
    <div className="relative">
      <select
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="appearance-none w-full h-12 rounded-(--radius-sm) border-2 border-line-strong bg-surface-raised pr-(--space-3) pl-9 text-base text-ink hover:border-ink-muted truncate"
      >
        <option value="">{allLabel}</option>
        {options.map((o) => (
          <option key={o.id} value={o.id}>
            {o.name}
          </option>
        ))}
      </select>
      <ChevronDown size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted" />
    </div>
  );
}
