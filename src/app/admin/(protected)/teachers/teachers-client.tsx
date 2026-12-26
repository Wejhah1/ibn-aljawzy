"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Sheet, Switch } from "@/components/id/controls";
import { Go, Icon, Row, ShamsaSmall, Sq } from "@/components/id/ui";
import { AccountReady, NewAccountForm, PasswordReset, Problem, useRun, type NewLogin } from "@/components/accounts";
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
type Open = { kind: "new"; circle: Circle } | { kind: "edit"; id: string } | ({ kind: "done" } & NewLogin);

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
          {open.kind === "done" && <AccountReady {...open} path="/admin/login?as=teacher" onClose={() => setOpen(null)} />}
          {now && <EditTeacher key={now.id} teacher={now} circles={circles} onPassword={(password) => setOpen({ kind: "done", name: now.name, username: now.username, password })} />}
        </Sheet>
      )}
    </main>
  );
}

function NewTeacher({ circle, first, onDone }: { circle: Circle; first: boolean; onDone: (d: NewLogin) => void }) {
  return (
    <NewAccountForm
      head={
        <div className="flex items-center gap-3">
          <ShamsaSmall i={circle.i} w={44} />
          <h2>معلم حلقة {circle.short}</h2>
        </div>
      }
      nameLabel="اسم المعلم"
      initialName={first ? (circle.teacher ?? "") : ""}
      create={(d) => createTeacherAction({ circleId: circle.id, ...d })}
      onDone={onDone}
    />
  );
}

function EditTeacher({ teacher: t, circles, onPassword }: { teacher: Teacher; circles: Circle[]; onPassword: (p: string) => void }) {
  const { error, busy, run } = useRun();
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
      <Problem text={error} />
      <PasswordReset save={(p) => setTeacherPasswordAction(t.id, p)} onDone={onPassword} />
    </div>
  );
}
