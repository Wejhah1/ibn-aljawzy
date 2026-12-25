"use client";

import { useState, useTransition } from "react";
import { finishLoginAction, startLoginAction } from "./actions";
import { LoginShell } from "@/components/id/login-shell";
import { CodeField, Resend } from "@/components/id/code-field";

const NET = "تأكد من الاتصال ثم جرّب مرة أخرى";

export default function ParentLoginPage() {
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  /** رقم آخر طلب للرمز، 0 قبل طلبه */
  const [asked, setAsked] = useState(0);
  const [sms, setSms] = useState(false);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [busy, start] = useTransition();

  const ask = () =>
    start(async () => {
      setError("");
      // عند الدخول المباشر ينتقل الخادم إلى البوابة ولا يعيد نتيجة
      const r = await startLoginAction(phone).catch(() => ({ error: NET }) as Awaited<ReturnType<typeof startLoginAction>>);
      if (!r) return;
      if (r.error) return setError(r.error);
      setCode("");
      setSms(!!r.sms);
      setNote(r.sent ? "" : (r.note ?? NET));
      setAsked((n) => n + 1);
    });
  const enter = () =>
    start(async () => {
      setError("");
      const r = await finishLoginAction(phone, code).catch(() => ({ error: NET }));
      if (r?.error) setError(r.error);
    });
  const alert = error && (
    <p role="alert" className="note" style={{ background: "var(--redl)", color: "var(--red)" }}>
      {error}
    </p>
  );

  return (
    <LoginShell tab="parent">
      {asked ? (
        <form
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (code.length === 6 && !busy) enter();
          }}
        >
          <h2>اكتب الرمز</h2>
          {note ? (
            <p className="note">
              {note}
              <br />
              وإن أعطتك الإدارة رمزًا فاكتبه هنا.
            </p>
          ) : (
            <p>
              أرسلناه في {sms ? "رسالة نصية" : "واتساب"} إلى <span dir="ltr">{phone}</span>
            </p>
          )}
          <CodeField value={code} onChange={setCode} />
          {alert}
          <button type="submit" className="btn w" disabled={busy || code.length !== 6}>
            {busy ? "لحظة" : "دخول"}
          </button>
          <div className="flex flex-wrap items-center justify-between gap-x-4">
            <Resend key={asked} busy={busy} wait={!note} onClick={ask} />

            <button
              type="button"
              className="lnk min-h-11"
              onClick={() => {
                setAsked(0);
                setError("");
              }}
            >
              غيّر الرقم
            </button>
          </div>
          {!note && <small>لم يصلك؟ تواصل مع الإدارة لتعطيك رمزًا.</small>}
        </form>
      ) : (
        <form
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (!busy) ask();
          }}
        >
          <h2>تابع ابنك من جوالك</h2>
          <label className="fld">
            رقم الجوال المسجّل لدينا
            <input name="phone" type="tel" inputMode="tel" autoComplete="tel" required dir="ltr" placeholder="05xxxxxxxx" style={{ textAlign: "right", fontSize: 20 }} value={phone} onChange={(e) => setPhone(e.target.value)} />
          </label>
          {alert}
          <button type="submit" className="btn w" disabled={busy}>
            {busy ? "لحظة" : "دخول"}
          </button>
        </form>
      )}
    </LoginShell>
  );
}
