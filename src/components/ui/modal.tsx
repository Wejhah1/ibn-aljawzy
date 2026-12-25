"use client";

import { type ReactNode } from "react";
import { Sheet } from "@/components/id/controls";
import { Icon } from "@/components/id/ui";

export function Modal({ title, onClose, children, maxWidth = "480px" }: { title: string; onClose: () => void; children: ReactNode; maxWidth?: string }) {
  return (
    <Sheet onClose={onClose} label={title} maxWidth={maxWidth}>
      <div className="mb-4 flex items-center gap-3">
        <h2 className="flex-1">{title}</h2>
        <button type="button" onClick={onClose} className="ib" style={{ background: "var(--l)" }} aria-label="إغلاق">
          <Icon name="إغلاق" size={20} />
        </button>
      </div>
      <div className="rounded-(--radius-md) bg-white p-(--space-4)">{children}</div>
    </Sheet>
  );
}
