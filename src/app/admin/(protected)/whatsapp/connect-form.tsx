"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { saveWaAction } from "./actions";

/** جوال التجربة والرمز. الرمز يذهب إلى الخادم فقط ولا يعود إلى المتصفح. */
export function ConnectForm({ phone, connected }: { phone: string; connected: boolean }) {
  const [to, setTo] = useState(phone);
  const [token, setToken] = useState("");
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  return (
    <form
      className="wcard grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        setError("");
        start(async () => {
          const r = await saveWaAction(to, token).catch(() => ({ error: "تعذّر الحفظ، تأكد من الاتصال" }));
          if (r.error) return setError(r.error);
          setToken("");
          toast.success(token ? "رُبط واتساب" : "حُفظ الجوال");
        });
      }}
    >
      <label className="fld">
        جوال التجربة
        <input type="tel" inputMode="tel" dir="ltr" required placeholder="05xxxxxxxx" value={to} onChange={(e) => setTo(e.target.value)} style={{ textAlign: "right" }} />
      </label>
      <label className="fld">
        رمز الوصول من Meta
        <input type="password" autoComplete="off" dir="ltr" required={!connected} placeholder={connected ? "اتركه فارغًا ليبقى الرمز الحالي" : "EAA…"} value={token} onChange={(e) => setToken(e.target.value)} style={{ textAlign: "right" }} />
      </label>
      {error && (
        <p role="alert" className="note" style={{ background: "var(--redl)", color: "var(--red)" }}>
          {error}
        </p>
      )}
      <button type="submit" className="btn w" disabled={pending}>
        {pending ? "لحظة" : connected ? "احفظ" : "اربط واتساب"}
      </button>
    </form>
  );
}
