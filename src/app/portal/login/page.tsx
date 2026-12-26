"use client";

import { useEffect, useState, useTransition } from "react";
import { finishLoginAction, startLoginAction } from "./actions";
import { saveLang } from "@/lib/lang";
import { LoginShell } from "@/components/id/login-shell";
import { CodeField, Resend } from "@/components/id/code-field";

/** أهل الحلقة الصباحية قد لا يقرؤون العربية */
const IN_ENGLISH: [string, string][] = [
  ["الرجاء إدخال", "Please enter your phone number."],
  ["غير صالح", "This phone number is not valid."],
  ["لا يوجد طالب", "No student is registered with this number. Check it, or contact the school."],
  ["ستة أرقام", "The code has six digits."],
  ["الاتصال", "Check your connection and try again."],
  ["كثيرة", "Too many tries. Please try again later, or contact the school."],
  ["انتهى", "This code has expired. Ask for a new one."],
  ["غير صحيح", "This code is not correct."],
  ["تعذّر إرسال", "We could not send the code. Please try again."],
];
const english = (ar: string) => IN_ENGLISH.find(([k]) => ar.includes(k))?.[1] ?? "Something went wrong. Please try again, or contact the school.";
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
  const [en, setEn] = useState(false);
  const t = (ar: string, e: string) => (en ? e : ar);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- الكعكة لا تُقرأ إلا في المتصفح
  useEffect(() => setEn(/(^|; )lang=en/.test(document.cookie)), []);
  const flip = () => {
    saveLang(en ? "ar" : "en");
    setEn(!en);
  };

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
      {en ? english(error) : error}
    </p>
  );

  return (
    <LoginShell tab="parent" en={en} onLang={flip}>
      {asked ? (
        <form
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (code.length === 6 && !busy) enter();
          }}
        >
          <h2>{t("اكتب الرمز", "Enter the code")}</h2>
          {note ? (
            <p className="note">
              {en ? english(note) : note}
              <br />
              {t("وإن أعطتك الإدارة رمزًا فاكتبه هنا.", "If the school gave you a code, enter it here.")}
            </p>
          ) : (
            <p>
              {en ? `We sent it by ${sms ? "SMS" : "WhatsApp"} to` : `أرسلناه في ${sms ? "رسالة نصية" : "واتساب"} إلى`} <span dir="ltr">{phone}</span>
            </p>
          )}
          <CodeField value={code} onChange={setCode} />
          {alert}
          <button type="submit" className="btn w" disabled={busy || code.length !== 6}>
            {busy ? t("لحظة", "One moment") : t("دخول", "Sign in")}
          </button>
          <div className="flex flex-wrap items-center justify-between gap-x-4">
            <Resend key={asked} en={en} busy={busy} wait={!note} onClick={ask} />

            <button
              type="button"
              className="lnk min-h-11"
              onClick={() => {
                setAsked(0);
                setError("");
              }}
            >
              {t("غيّر الرقم", "Change number")}
            </button>
          </div>
          {!note && <small>{t("لم يصلك؟ تواصل مع الإدارة لتعطيك رمزًا.", "Did not get it? Ask the school for a code.")}</small>}
        </form>
      ) : (
        <form
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (!busy) ask();
          }}
        >
          <h2>{t("تابع ابنك من جوالك", "Follow your son from your phone")}</h2>
          <label className="fld">
            {t("رقم الجوال المسجّل لدينا", "The phone number we have for you")}
            <input name="phone" type="tel" inputMode="tel" autoComplete="tel" required dir="ltr" placeholder="05xxxxxxxx" style={{ textAlign: en ? "left" : "right", fontSize: 20 }} value={phone} onChange={(e) => setPhone(e.target.value)} />
          </label>
          {alert}
          <button type="submit" className="btn w" disabled={busy}>
            {busy ? t("لحظة", "One moment") : t("دخول", "Sign in")}
          </button>
        </form>
      )}
    </LoginShell>
  );
}
