"use client";

import { toast } from "sonner";
import { Row } from "@/components/id/ui";

/** سطر ينسخ قيمة لا تُعرض، لأن الرابط فيه مفتاح الاستقبال */
export function CopyRow({ title, sub, value }: { title: string; sub: string; value: string }) {
  const copy = () =>
    navigator.clipboard.writeText(value).then(
      () => toast.success(`نُسخ ${title}`),
      () => toast.error("المتصفح منع النسخ، جرّب من متصفح آخر")
    );
  return (
    <Row
      title={title}
      sub={sub}
      end={
        <button type="button" className="btn t flex-none" onClick={copy} aria-label={`انسخ ${title}`}>
          انسخ
        </button>
      }
    />
  );
}
