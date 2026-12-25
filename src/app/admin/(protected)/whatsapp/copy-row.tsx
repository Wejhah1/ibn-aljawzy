"use client";

import { useRef, useState } from "react";
import { toast } from "sonner";

/** سطر ينسخ قيمة فيها مفتاح الاستقبال. لا تظهر إلا إن منع المتصفح النسخ، فتُنسخ باليد. */
export function CopyRow({ title, sub, value }: { title: string; sub: string; value: string }) {
  const box = useRef<HTMLInputElement>(null);
  const [byHand, setByHand] = useState(false);
  const copy = async () => {
    let ok = await navigator.clipboard?.writeText(value).then(
      () => true,
      () => false
    );
    if (!ok && box.current) {
      box.current.focus();
      box.current.select();
      ok = document.execCommand("copy");
    }
    setByHand(!ok);
    if (ok) toast.success(`نُسخ ${title}`);
    else toast.error("المتصفح منع النسخ. القيمة محددة الآن، فانسخها باليد");
  };
  return (
    <div className="li flex-wrap">
      <span className="x">
        <b>{title}</b>
        <small>{sub}</small>
      </span>
      <button type="button" className="btn t flex-none" onClick={copy} aria-label={`انسخ ${title}`}>
        انسخ
      </button>
      <input ref={box} readOnly dir="ltr" value={value} aria-label={title} tabIndex={byHand ? 0 : -1} aria-hidden={!byHand} className={byHand ? "inp m-0! w-full" : "sr-only"} onFocus={(e) => e.target.select()} />
    </div>
  );
}
