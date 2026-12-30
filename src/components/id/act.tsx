"use client";

import { useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

/** زر ينفّذ أمرًا واحدًا، ثم يخبر بنتيجته ويحدّث الصفحة */
export function Act({ run, done, then, className, children }: { run: () => Promise<{ error?: string } | null | void>; done: string; then?: () => void; className: string; children: ReactNode }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <button
      type="button"
      className={className}
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        const r = await run().catch(() => ({ error: "تعذّر الاتصال، جرّب مرة أخرى" }));
        setBusy(false);
        if (r?.error) return void toast.error(r.error);
        toast.success(done);
        then?.();
        router.refresh();
      }}
    >
      {children}
    </button>
  );
}
