"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { saveSmsAction } from "./actions";

/** مفتاح توكيد أو Authentica، ويُعرف من شكله. يذهب إلى الخادم فقط ولا يعود إلى المتصفح. */
export function SmsForm({ connected }: { connected: boolean }) {
  const [key, setKey] = useState("");
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  return (
    <form
      className="wcard grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        setError("");
        start(async () => {
          const r = await saveSmsAction(key).catch(() => ({ error: "تعذّر الحفظ، تأكد من الاتصال" }));
          if (r.error) return setError(r.error);
          setKey("");
          toast.success("صار الرمز يصل برسالة نصية");
        });
      }}
    >
      <label className="fld">
        مفتاح توكيد (API Key)
        <input type="password" autoComplete="off" dir="ltr" required placeholder={connected ? "الصق مفتاحًا جديدًا لتغييره" : "الصقه هنا"} value={key} onChange={(e) => setKey(e.target.value)} style={{ textAlign: "right" }} />
      </label>
      {error && (
        <p role="alert" className="note" style={{ background: "var(--redl)", color: "var(--red)" }}>
          {error}
        </p>
      )}
      <button type="submit" className={connected ? "btn g w" : "btn w"} disabled={pending || !key.trim()}>
        {pending ? "لحظة" : connected ? "غيّر المفتاح" : "اربط الرسائل النصية"}
      </button>
    </form>
  );
}
