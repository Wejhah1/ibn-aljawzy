"use client";

import { useRef, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { AccountReady, NewAccountForm, Password, PasswordReset, Problem, useRun, type NewLogin } from "@/components/accounts";
import { Seg, Sheet, Switch } from "@/components/id/controls";
import { Go, Icon, Row, Section, Sq } from "@/components/id/ui";
import { logoutAction } from "@/app/admin/login/actions";
import { changePasswordAction, createStaffAction, resetPasswordAction, saveInfoAction, saveMessageAction, setActiveAction, setRoleAction, type Role } from "./actions";
import { MESSAGES, SAMPLE, WORDS, type MessageKey } from "./messages";

type Info = { mosque_name: string; address: string; contact_phone: string };
interface Staff {
  id: string;
  name: string;
  username: string;
  admin: boolean;
  active: boolean;
  me: boolean;
}
type Open = { kind: "info" } | { kind: "message"; key: MessageKey } | { kind: "new" } | { kind: "staff"; id: string } | { kind: "password" } | ({ kind: "done" } & NewLogin);
const ROLES = [["supervisor", "مشرف"], ["admin", "مدير"]] as const;
const KEYS = Object.keys(MESSAGES) as MessageKey[];

export function SettingsClient({ trial, isAdmin, info, texts, staff, myUsername }: { trial: boolean; isAdmin: boolean; info: Info; texts: Record<MessageKey, string>; staff: Staff[]; myUsername: string }) {
  const [open, setOpen] = useState<Open | null>(null);
  const close = () => setOpen(null);
  const saved = (t = "حُفظ") => {
    toast.success(t);
    close();
  };
  const one = open?.kind === "staff" ? staff.find((s) => s.id === open.id) : undefined;
  return (
    <main className="pad">
      <div className="two">
        <div className="grid content-start gap-[26px]">
          <Section title="المجمع">
            <div className="list">
              <Row onClick={() => setOpen({ kind: "info" })} start={<Sq icon="المجمع" />} title={info.mosque_name} sub={info.contact_phone && info.address ? "العنوان ورقم التواصل" : `لم يُكتب ${!info.contact_phone && !info.address ? "العنوان ولا رقم التواصل" : info.address ? "رقم التواصل" : "العنوان"}`} end={<Go />} />
            </div>
          </Section>
          <Section title="رسائل واتساب">
            <div className="list">
              {KEYS.map((key) => (
                <Row key={key} onClick={() => setOpen({ kind: "message", key })} start={<Sq icon="رسالة" />} title={MESSAGES[key].title} sub={MESSAGES[key].sub} end={<Go />} />
              ))}
            </div>
          </Section>
        </div>
        <div className="grid content-start gap-[26px]">
          {isAdmin && (
            <Section title="حسابات الإدارة">
              <div className="list">
                {staff.map((s) => (
                  <Row key={s.id} onClick={s.me ? undefined : () => setOpen({ kind: "staff", id: s.id })} start={<Sq icon="ولي الأمر" />} title={s.name} sub={`${s.admin ? "مدير" : "مشرف"}${s.me ? "، أنت" : ""}${s.active ? "" : "، موقوف"}`} end={s.me ? undefined : <Go />} />
                ))}
                <button type="button" className="li justify-center font-bold" style={{ color: "var(--c)" }} onClick={() => setOpen({ kind: "new" })}>
                  <Icon name="زائد" size={22} />
                  أضف حسابًا
                </button>
              </div>
              <div className="list mt-3">
                <Row href="/admin/teachers" start={<Sq icon="معلّم" />} title="حسابات المعلمين" sub="حساب لمعلم كل حلقة" end={<Go />} />
              </div>
            </Section>
          )}
          <Section title="حسابي">
            <div className="list">
              <Row onClick={() => setOpen({ kind: "password" })} start={<Sq icon="قفل" />} title="غيّر كلمة المرور" sub={`اسم المستخدم: ${myUsername}`} end={<Go />} />
            </div>
            <form action={logoutAction} className="mt-3">
              <button type="submit" className="btn r w">
                <Icon name="خروج" size={20} />
                تسجيل الخروج
              </button>
            </form>
          </Section>
        </div>
      </div>
      {open && (
        <Sheet label="الإعدادات" onClose={close}>
          {open.kind === "info" && <InfoForm info={info} onDone={() => saved()} />}
          {open.kind === "message" && <MessageForm key={open.key} id={open.key} text={texts[open.key]} onDone={() => saved()} />}
          {open.kind === "new" && <NewStaff trial={trial} onDone={(d) => setOpen({ kind: "done", ...d })} />}
          {open.kind === "done" && <AccountReady {...open} path="/admin/login" onClose={close} />}
          {one && <EditStaff key={one.id} staff={one} onPassword={(password) => setOpen({ kind: "done", name: one.name, username: one.username, password })} />}
          {open.kind === "password" && <MyPassword onDone={() => saved("تغيّرت كلمة المرور")} />}
        </Sheet>
      )}
    </main>
  );
}

const Save = ({ busy, text = "احفظ" }: { busy: boolean; text?: string }) => (
  <button type="submit" className="btn w" disabled={busy}>
    {busy ? "لحظة" : text}
  </button>
);

function InfoForm({ info, onDone }: { info: Info; onDone: () => void }) {
  const [v, set] = useState(info);
  const { error, busy, run } = useRun();
  const submit = (e: FormEvent) => {
    e.preventDefault();
    run(() => saveInfoAction(v), onDone);
  };
  return (
    <form onSubmit={submit} className="grid gap-4">
      <div>
        <h2>بيانات المجمع</h2>
        <p style={{ color: "var(--soft)" }}>تظهر للزوار وأولياء الأمور</p>
      </div>
      <label className="fld">
        اسم المسجد
        <input required maxLength={200} value={v.mosque_name} onChange={(e) => set({ ...v, mosque_name: e.target.value })} />
      </label>
      <label className="fld">
        العنوان
        <input maxLength={200} value={v.address} onChange={(e) => set({ ...v, address: e.target.value })} placeholder="الحي والشارع" />
      </label>
      <label className="fld">
        رقم التواصل
        <input maxLength={30} type="tel" dir="ltr" style={{ textAlign: "right" }} value={v.contact_phone} onChange={(e) => set({ ...v, contact_phone: e.target.value })} placeholder="05xxxxxxxx" />
      </label>
      <Problem text={error} />
      <Save busy={busy} />
    </form>
  );
}

function MessageForm({ id, text, onDone }: { id: MessageKey; text: string; onDone: () => void }) {
  const [v, set] = useState(text);
  const box = useRef<HTMLTextAreaElement>(null);
  const { error, busy, run } = useRun();
  const m = MESSAGES[id];
  const put = (w: string) => {
    const el = box.current!;
    const at = el.selectionStart + w.length + 2;
    set(`${v.slice(0, el.selectionStart)}{${w}}${v.slice(el.selectionEnd)}`);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(at, at);
    });
  };
  const seen = m.words.reduce((t, w) => t.replaceAll(`{${WORDS[w]}}`, SAMPLE[w]), v);
  return (
    <form
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => saveMessageAction(id, v), onDone);
      }}
    >
      <h2>{m.title}</h2>
      <label className="fld">
        النص
        <textarea ref={box} required rows={5} maxLength={1000} value={v} onChange={(e) => set(e.target.value)} />
      </label>
      <div>
        <p className="mb-2 text-[15px]" style={{ color: "var(--soft)" }}>
          اضغط الكلمة لتضيفها، ويكتب الموقع بدلها ما يخص كل طالب
        </p>
        <div className="flex flex-wrap gap-2">
          {m.words.map((w) => (
            <button key={w} type="button" className="btn s t" onClick={() => put(WORDS[w])}>
              {WORDS[w]}
            </button>
          ))}
        </div>
      </div>
      <div>
        <p className="mb-2 text-[15px] font-medium">كما تصل إلى ولي الأمر</p>
        <p className="wcard whitespace-pre-wrap leading-relaxed">{seen}</p>
      </div>
      <Problem text={error} />
      <Save busy={busy} />
    </form>
  );
}

function NewStaff({ trial, onDone }: { trial: boolean; onDone: (d: NewLogin) => void }) {
  const [role, setRole] = useState<Role>("supervisor");
  return (
    <NewAccountForm head={<h2>حساب جديد</h2>} nameLabel="الاسم" create={(d) => createStaffAction({ ...d, role })} onDone={onDone}>
      <div>
        <Seg label="الصلاحية" value={role} onChange={setRole} items={ROLES} />
        <p className="mt-2 text-[15px]" style={{ color: "var(--soft)" }}>
          {role === "admin" ? "المدير يفعل كل شيء، ومعه إدارة الحسابات" : "المشرف يستعمل كل الأقسام إلا إدارة الحسابات"}
        </p>
      </div>
      {trial && <p className="note">هذه نسخة التجربة. إنشاء الحسابات من الموقع الرسمي.</p>}
    </NewAccountForm>
  );
}

function EditStaff({ staff: s, onPassword }: { staff: Staff; onPassword: (p: string) => void }) {
  const { error, busy, run } = useRun();
  return (
    <div className="grid gap-4">
      <div>
        <h2>{s.name}</h2>
        <p style={{ color: "var(--soft)" }}>
          اسم المستخدم: <b dir="ltr">{s.username}</b>
        </p>
      </div>
      <Seg label="الصلاحية" value={s.admin ? "admin" : "supervisor"} onChange={(r: Role) => !busy && r !== (s.admin ? "admin" : "supervisor") && run(() => setRoleAction(s.id, r), () => toast.success(r === "admin" ? "صار مديرًا" : "صار مشرفًا"))} items={ROLES} />
      <div className="list">
        <Row title="الحساب يعمل" sub={s.active ? "أوقفه إن ترك العمل معكم" : "لا يستطيع استعمال الموقع الآن"} end={<Switch on={s.active} label="الحساب يعمل" disabled={busy} onChange={(v) => run(() => setActiveAction(s.id, v), () => toast.success(v ? "عاد الحساب للعمل" : "توقف الحساب"))} />} />
      </div>
      <Problem text={error} />
      <PasswordReset save={(p) => resetPasswordAction(s.id, p)} onDone={onPassword} />
    </div>
  );
}

function MyPassword({ onDone }: { onDone: () => void }) {
  const [password, setPassword] = useState("");
  const { error, busy, run } = useRun();
  return (
    <form
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => changePasswordAction(password), onDone);
      }}
    >
      <h2>كلمة مرور جديدة</h2>
      <Password label="كلمة المرور" value={password} onChange={setPassword} />
      <Problem text={error} />
      <Save busy={busy} text="غيّرها" />
    </form>
  );
}
