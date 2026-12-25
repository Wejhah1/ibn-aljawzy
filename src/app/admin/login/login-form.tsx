"use client";

import { useActionState } from "react";
import { loginAction, signupAction, type AuthState } from "./actions";

const Err = ({ state }: { state: AuthState }) =>
  state?.error ? (
    <p role="alert" className="note" style={{ background: "var(--redl)", color: "var(--red)" }}>
      {state.error}
    </p>
  ) : null;

export function LoginForm({ hasNoAccounts, teacher }: { hasNoAccounts: boolean; teacher: boolean }) {
  const [loginState, login, loginPending] = useActionState<AuthState, FormData>(loginAction, null);
  const [signupState, signup, signupPending] = useActionState<AuthState, FormData>(signupAction, null);

  if (hasNoAccounts)
    return (
      <form action={signup} className="grid gap-4">
        <h2>أنشئ حساب المدير الأول</h2>
        <label className="fld">
          الاسم الكامل
          <input name="full_name" required autoComplete="name" />
        </label>
        <label className="fld">
          اسم المستخدم
          <input name="username" required autoComplete="username" dir="ltr" />
        </label>
        <label className="fld">
          كلمة المرور
          <input name="password" type="password" required minLength={8} autoComplete="new-password" dir="ltr" />
        </label>
        <label className="fld">
          كلمة المرور مرة أخرى
          <input name="confirm_password" type="password" required minLength={8} autoComplete="new-password" dir="ltr" />
        </label>
        <Err state={signupState} />
        <button type="submit" className="btn w" disabled={signupPending}>
          {signupPending ? "لحظة" : "أنشئ الحساب"}
        </button>
      </form>
    );

  return (
    <form action={login} className="grid gap-4">
      <h2>{teacher ? "أهلًا بمعلمنا" : "لوحة الإدارة"}</h2>
      <label className="fld">
        اسم المستخدم
        <input name="username" required autoComplete="username" autoCapitalize="none" dir="ltr" />
      </label>
      <label className="fld">
        كلمة المرور
        <input name="password" type="password" required autoComplete="current-password" dir="ltr" />
      </label>
      <Err state={loginState} />
      <button type="submit" className="btn w" disabled={loginPending}>
        {loginPending ? "لحظة" : "دخول"}
      </button>
      <p className="text-[15px]" style={{ color: "var(--soft)" }}>
        ليس لديك حساب؟ يضيفك مدير المجمع من الإعدادات.
      </p>
    </form>
  );
}
