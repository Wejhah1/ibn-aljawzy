"use client";

import { useEffect, useState } from "react";
import { toEnglishDigits } from "@/lib/text";

/** خانة رمز التحقق، يملؤها الجوال وحده إن استطاع */
export function CodeField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <input
      className="binp"
      dir="ltr"
      style={{ textAlign: "center", letterSpacing: 10, fontVariantNumeric: "tabular-nums" }}
      type="text"
      inputMode="numeric"
      autoComplete="one-time-code"
      maxLength={6}
      aria-label="رمز التحقق"
      autoFocus
      value={value}
      onChange={(e) => onChange(toEnglishDigits(e.target.value).replace(/\D/g, ""))}
    />
  );
}

/** يعمل بعد دقيقة من آخر إرسال، أو فورًا إن لم يُرسل شيء (wait=false). يُعاد تركيبه بمفتاح جديد بعد كل إرسال ليبدأ العد. */
export function Resend({ busy, wait = true, onClick, en }: { en?: boolean; busy: boolean; wait?: boolean; onClick: () => void }) {
  const [left, setLeft] = useState(wait ? 60 : 0);
  useEffect(() => {
    const t = setInterval(() => setLeft((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(t);
  }, []);
  return (
    <button type="button" className="lnk min-h-11" disabled={busy || left > 0} onClick={onClick}>
      {en ? (left ? `Send again in ${left}s` : wait ? "Send the code again" : "Send the code") : left ? `أعد الإرسال بعد ${left} ثانية` : wait ? "أعد إرسال الرمز" : "أرسل الرمز"}
    </button>
  );
}
