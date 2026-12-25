"use client";

import { useActionState } from "react";
import { parentLoginAction, type LoginState } from "./actions";
import { LoginShell } from "@/components/id/login-shell";

export default function ParentLoginPage() {
  const [state, formAction, pending] = useActionState<LoginState, FormData>(parentLoginAction, null);
  return (
    <LoginShell tab="parent">
      <form action={formAction} className="grid gap-4">
        <h2>تابع ابنك من جوالك</h2>
        <label className="fld">
          رقم الجوال المسجّل لدينا
          <input name="phone" type="tel" inputMode="tel" autoComplete="tel" required dir="ltr" placeholder="05xxxxxxxx" style={{ textAlign: "right", fontSize: 20 }} />
        </label>
        {state?.error && (
          <p role="alert" className="note" style={{ background: "var(--redl)", color: "var(--red)" }}>
            {state.error}
          </p>
        )}
        <button type="submit" className="btn w" disabled={pending}>
          {pending ? "لحظة" : "دخول"}
        </button>
      </form>
    </LoginShell>
  );
}
