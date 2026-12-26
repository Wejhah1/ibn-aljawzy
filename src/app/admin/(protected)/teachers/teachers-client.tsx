"use client";

import { useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Sheet, Switch } from "@/components/id/controls";
import { Go, Icon, Row, ShamsaSmall, Sq } from "@/components/id/ui";
import { createTeacherAction, moveTeacherAction, setTeacherActiveAction, setTeacherPasswordAction } from "./actions";

interface Teacher {
  id: string;
  name: string;
  username: string;
  active: boolean;
  circleId: string;
}
interface Circle {
  id: string;
  i: number;
  short: string;
  teacher: string | null;
}
type Open = { kind: "new"; circle: Circle } | { kind: "edit"; id: string } | { kind: "done"; name: string; username: string; password: string };

const NET = "تعذّر الاتصال، جرّب مرة أخرى";

/** حساب لكل حلقة: ينشئه المدير، ويدخل به المعلم من تبويب «المعلم» في صفحة الدخول */
export function TeachersClient({ trial, teachers, circles }: { trial: boolean; teachers: Teacher[]; circles: Circle[] }) {
  const [open, setOpen] = useState<Open | null>(null);
  const known = new Set(circles.map((c) => c.id));
  const lost = teachers.filter((t) => !known.has(t.circleId));
  const row = (t: Teacher) => <Row key={t.id} onClick={() => setOpen({ kind: "edit", id: t.id })} start={<Sq icon="معلّم" />} title={t.name} sub={t.active ? `اسم المستخدم: ${t.username}` : "حسابه موقوف"} end={<Go />} />;
  const now = open?.kind === "edit" ? teachers.find((t) => t.id === open.id) : undefined;
  return (
    <main className="pad" style={{ maxWidth: 760 }}>
      <p className="mb-4 leading-snug" style={{ color: "var(--soft)" }}>
        المعلم يرى حلقته فقط: يحضّر ويسمّع. ولا تفتح له لوحة الإدارة.
      </p>
      {trial && <p className="note mb-4">هذه نسخة التجربة، شاهد الصفحة هنا. أما إنشاء الحسابات فمن الموقع الرسمي.</p>}
      <div className="grid gap-5">
        {circles.map((c) => {
          const mine = teachers.filter((t) => t.circleId === c.id);
          return (
            <section key={c.id}>
              <h2 className="mb-2 flex items-center gap-2 text-[18px]">
                <ShamsaSmall i={c.i} w={28} />
                حلقة {c.short}
              </h2>
              <div className="list">
                {mine.map(row)}
                <button type="button" className="li justify-center font-bold" style={{ color: "var(--c)" }} onClick={() => setOpen({ kind: "new", circle: c })}>
                  <Icon name="زائد" size={22} />
                  {mine.length ? "أضف معلمًا آخر" : "أنشئ حساب المعلم"}
                </button>
              </div>
            </section>
          );
        })}
        {lost.length > 0 && (
          <section>
            <h2 className="mb-2 text-[18px]">بلا حلقة في هذا الموسم</h2>
            <div className="list">{lost.map(row)}</div>
          </section>
        )}
      </div>
      {open && (
        <Sheet label="حساب المعلم" onClose={() => setOpen(null)}>
          {open.kind === "new" && <NewTeacher circle={open.circle} first={!teachers.some((t) => t.circleId === open.circle.id)} onDone={(d) => setOpen({ kind: "done", ...d })} />}
          {open.kind === "done" && <Done {...open} onClose={() => setOpen(null)} />}
          {now && <EditTeacher key={now.id} teacher={now} circles={circles} onPassword={(password) => setOpen({ kind: "done", name: now.name, username: now.username, password })} />}
        </Sheet>
      )}
    </main>
  );
}

function Password({ value, onChange, label }: { value: string; onChange: (v: string) => void; label: string }) {
  return (
    <label className="fld">
      {label}
      <input required minLength={8} maxLength={72} value={value} onChange={(e) => onChange(e.target.value)} autoComplete="off" autoCapitalize="none" spellCheck={false} dir="ltr" placeholder="8 أحرف على الأقل" />
    </label>
  );
}
const Problem = ({ text }: { text: string }) =>
  text ? (
    <p className="note" role="alert" style={{ background: "var(--redl)", color: "var(--red)" }}>
      {text}
    </p>
  ) : null;

function NewTeacher({ circle, first, onDone }: { circle: Circle; first: boolean; onDone: (d: { name: string; username: string; password: string }) => void }) {
  const router = useRouter();
  const [name, setName] = useState(first ? (circle.teacher ?? "") : "");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, start] = useTransition();
  const submit = (e: FormEvent) => {
    e.preventDefault();
    start(async () => {
      const r = await createTeacherAction({ circleId: circle.id, name, username, password }).catch(() => ({ error: NET }));
      if (r.error) return setError(r.error);
      onDone({ name: name.trim(), username: username.trim().toLowerCase(), password });
      router.refresh();
    });
  };
  return (
    <form onSubmit={submit} className="grid gap-4">
      <div className="flex items-center gap-3">
        <ShamsaSmall i={circle.i} w={44} />
        <h2>معلم حلقة {circle.short}</h2>
      </div>
      <label className="fld">
        اسم المعلم
        <input required maxLength={80} value={name} onChange={(e) => setName(e.target.value)} autoComplete="off" />
      </label>
      <label className="fld">
        اسم المستخدم
        <input required maxLength={30} value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="off" autoCapitalize="none" spellCheck={false} dir="ltr" placeholder="بالإنجليزية" />
      </label>
      <Password label="كلمة المرور" value={password} onChange={setPassword} />
      <Problem text={error} />
      <button type="submit" className="btn w" disabled={busy}>
        {busy ? "لحظة" : "أنشئ الحساب"}
      </button>
    </form>
  );
}

function Done({ name, username, password, onClose }: { name: string; username: string; password: string; onClose: () => void }) {
  const link = `${location.origin}/admin/login?as=teacher`;
  const copy = () =>
    navigator.clipboard
      .writeText(`السلام عليكم ورحمة الله وبركاته\nهذا حسابك في موقع مجمع الطرباق القرآني:\n${link}\nاسم المستخدم: ${username}\nكلمة المرور: ${password}`)
      .then(() => toast.success("نُسخت، أرسلها إلى المعلم"), () => toast.error("لم تُنسخ، انسخها بيدك"));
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

function EditTeacher({ teacher: t, circles, onPassword }: { teacher: Teacher; circles: Circle[]; onPassword: (p: string) => void }) {
  const router = useRouter();
  const [password, setPassword] = useState("");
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
  return (
    <div className="grid gap-4">
      <div>
        <h2>{t.name}</h2>
        <p style={{ color: "var(--soft)" }}>
          اسم المستخدم: <b dir="ltr">{t.username}</b>
        </p>
      </div>
      <div className="list">
        <Row title="الحساب يعمل" sub={t.active ? "أوقفه إن ترك المعلم الحلقة" : "لا يستطيع الدخول الآن"} end={<Switch on={t.active} label="الحساب يعمل" disabled={busy} onChange={(v) => run(() => setTeacherActiveAction(t.id, v), () => toast.success(v ? "عاد الحساب للعمل" : "توقف الحساب"))} />} />
      </div>
      <label className="fld">
        حلقته
        <select value={circles.some((c) => c.id === t.circleId) ? t.circleId : ""} disabled={busy} onChange={(e) => run(() => moveTeacherAction(t.id, e.target.value), () => toast.success("انتقل إلى الحلقة"))}>
          {!circles.some((c) => c.id === t.circleId) && (
            <option value="" disabled>
              اختر الحلقة
            </option>
          )}
          {circles.map((c) => (
            <option key={c.id} value={c.id}>
              {c.short}
            </option>
          ))}
        </select>
      </label>
      <form
        className="grid gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          run(() => setTeacherPasswordAction(t.id, password), () => onPassword(password));
        }}
      >
        <Password label="كلمة مرور جديدة، إن نسيها" value={password} onChange={setPassword} />
        <button type="submit" className="btn s w" disabled={busy || !password}>
          {busy ? "لحظة" : "غيّر كلمة المرور"}
        </button>
      </form>
      <Problem text={error} />
    </div>
  );
}
