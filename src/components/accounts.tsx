"use client";

import { useState, useTransition, type FormEvent, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Row } from "@/components/id/ui";

/** قطع مشتركة بين حسابات المعلمين وحسابات الإدارة */
export interface NewLogin {
  name: string;
  username: string;
  password: string;
}
export const NET = "تعذّر الاتصال، جرّب مرة أخرى";

/** ينفّذ أمرًا، ويعرض خطأه في النافذة نفسها، ويحدّث الصفحة إن نجح */
export function useRun() {
  const router = useRouter();
  const [error, setError] = useState("");
  const [busy, start] = useTransition();
  const run = (f: () => Promise<{ error?: string }>, ok: () => void) =>
    start(async () => {
      const r = await f().catch(() => ({ error: NET }));
      setError(r.error ?? "");
      if (r.error) return;
      ok();
      router.refresh();
    });
  return { error, busy, run };
}

export function Password({ value, onChange, label }: { value: string; onChange: (v: string) => void; label: string }) {
  return (
    <label className="fld">
      {label}
      <input required minLength={8} maxLength={72} value={value} onChange={(e) => onChange(e.target.value)} autoComplete="off" autoCapitalize="none" spellCheck={false} dir="ltr" placeholder="8 أحرف على الأقل" />
    </label>
  );
}

export const Problem = ({ text }: { text: string }) =>
  text ? (
    <p className="note" role="alert" style={{ background: "var(--redl)", color: "var(--red)" }}>
      {text}
    </p>
  ) : null;

export function NewAccountForm({ head, nameLabel, initialName = "", children, create, onDone }: { head: ReactNode; nameLabel: string; initialName?: string; children?: ReactNode; create: (d: NewLogin) => Promise<{ error?: string }>; onDone: (d: NewLogin) => void }) {
  const [name, setName] = useState(initialName);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const { error, busy, run } = useRun();
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const d = { name: name.trim(), username: username.trim().toLowerCase(), password };
    run(() => create(d), () => onDone(d));
  };
  return (
    <form onSubmit={submit} className="grid gap-4">
      {head}
      <label className="fld">
        {nameLabel}
        <input required maxLength={80} value={name} onChange={(e) => setName(e.target.value)} autoComplete="off" />
      </label>
      <label className="fld">
        اسم المستخدم
        <input required maxLength={30} value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="off" autoCapitalize="none" spellCheck={false} dir="ltr" placeholder="بالإنجليزية" />
      </label>
      <Password label="كلمة المرور" value={password} onChange={setPassword} />
      {children}
      <Problem text={error} />
      <button type="submit" className="btn w" disabled={busy}>
        {busy ? "لحظة" : "أنشئ الحساب"}
      </button>
    </form>
  );
}

export function PasswordReset({ save, onDone }: { save: (p: string) => Promise<{ error?: string }>; onDone: (p: string) => void }) {
  const [password, setPassword] = useState("");
  const { error, busy, run } = useRun();
  return (
    <form
      className="grid gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => save(password), () => onDone(password));
      }}
    >
      <Password label="كلمة مرور جديدة، إن نسيها" value={password} onChange={setPassword} />
      <Problem text={error} />
      <button type="submit" className="btn s w" disabled={busy || !password}>
        {busy ? "لحظة" : "غيّر كلمة المرور"}
      </button>
    </form>
  );
}

export function AccountReady({ name, username, password, path, onClose }: NewLogin & { path: string; onClose: () => void }) {
  const copy = () =>
    navigator.clipboard
      .writeText(`السلام عليكم ورحمة الله وبركاته\nهذا حسابك في موقع مجمع الطرباق القرآني:\n${location.origin}${path}\nاسم المستخدم: ${username}\nكلمة المرور: ${password}`)
      .then(() => toast.success("نُسخت، أرسلها إليه"), () => toast.error("لم تُنسخ، انسخها بيدك"));
  return (
    <div className="grid gap-4">
      <h2>حساب {name} جاهز</h2>
      <div className="list">
        <Row title={<span dir="ltr">{username}</span>} sub="اسم المستخدم" />
        <Row title={<span dir="ltr">{password}</span>} sub="كلمة المرور، ولن تظهر مرة أخرى" />
      </div>
      <button type="button" className="btn w" onClick={copy}>
        انسخ بيانات الدخول
      </button>
      <button type="button" className="btn s w" onClick={onClose}>
        تم
      </button>
    </div>
  );
}
