"use client";

import { useActionState, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { Input, Label, Textarea } from "@/components/ui/input";
import { IconPicker } from "@/components/badges/icon-picker";
import { Art, Medal, Row, Sq } from "@/components/id/ui";
import { Seg, Sheet } from "@/components/id/controls";
import { StudentPicker, type PickStudent } from "@/components/id/student-picker";
import { MEDALS } from "@/lib/id/levels";
import { fmt, nStudentsA } from "@/lib/id/words";
import { grantFlagAction, grantMedalAction, toggleActiveAction, upsertAchievementAction, upsertBadgeAction, upsertFlagAction, type FormState } from "./actions";

interface Achievement {
  id: string;
  name: string;
  description: string | null;
  icon: string | null;
  points_awarded: number;
  is_active: boolean;
  display_duration_days: number | null;
}
interface Badge_ {
  id: string;
  name: string;
  description: string | null;
  icon: string | null;
  is_active: boolean;
  display_duration_days: number | null;
}
interface Flag {
  id: string;
  name: string;
  description: string | null;
  severity: "info" | "warning" | "critical";
  requires_action: boolean;
  is_active: boolean;
  display_duration_days: number | null;
}

type Kind = "achievements" | "badges" | "flags";
interface Target {
  kind: Kind;
  /** فارغ لوسام من أوسمة الهوية لم يُضف بعد إلى القاعدة، فيُضاف مع أول منح */
  id: string | null;
  name: string;
  points: number;
}
const SEVERITY = {
  info: { t: "للعلم فقط", fg: "var(--blu)", bg: "var(--blul)" },
  warning: { t: "للمتابعة", fg: "var(--amb)", bg: "var(--ambl)" },
  critical: { t: "مهمة", fg: "var(--red)", bg: "var(--redl)" },
} as const;

export function AchievementsPageClient({ achievements, badges, flags, students }: { achievements: Achievement[]; badges: Badge_[]; flags: Flag[]; students: PickStudent[] }) {
  const [tab, setTab] = useState<0 | 1>(0);
  const [manage, setManage] = useState(false);
  const [achievementModal, setAchievementModal] = useState<Achievement | "new" | null>(null);
  const [badgeModal, setBadgeModal] = useState<Badge_ | null>(null);
  const [flagModal, setFlagModal] = useState<Flag | "new" | null>(null);
  const [target, setTarget] = useState<Target | null>(null);

  const has = new Map(achievements.map((a) => [a.name, a]));
  const medals: Target[] = [
    ...MEDALS.filter((m) => has.get(m.name)?.is_active !== false).map((m) => ({ kind: "achievements" as const, id: has.get(m.name)?.id ?? null, name: m.name, points: has.get(m.name)?.points_awarded ?? m.points })),
    ...achievements.filter((a) => a.is_active && !MEDALS.some((m) => m.name === a.name)).map((a) => ({ kind: "achievements" as const, id: a.id, name: a.name, points: a.points_awarded })),
    ...badges.filter((b) => b.is_active).map((b) => ({ kind: "badges" as const, id: b.id, name: b.name, points: 0 })),
  ];

  return (
    <main className="pad">
      <Seg items={[[0, "الأوسمة"], [1, "العلامات"]] as const} value={tab} onChange={(k) => { setTab(k); setManage(false); }} label="القسم" />
      <div className="my-3 flex min-h-11 items-center justify-between">
        <span>{manage ? "عدّل أو أخفِ" : tab ? "للإدارة والمعلم فقط، ولا يراها الطالب" : "اختر الوسام، ثم من يستحقه"}</span>
        <span className="flex gap-4">
          <button type="button" className="lnk" onClick={() => setManage(!manage)}>
            {manage ? "تم" : "تعديل"}
          </button>
          <button type="button" className="lnk" onClick={() => (tab ? setFlagModal("new") : setAchievementModal("new"))}>
            {tab ? "علامة جديدة" : "وسام جديد"}
          </button>
        </span>
      </div>

      {tab === 0 && !manage && (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-2.5">
          {medals.map((m) => (
            <button key={`${m.kind}${m.name}`} type="button" onClick={() => setTarget(m)} className="grid content-start justify-items-center gap-1 rounded-[24px] bg-white px-2.5 pt-3.5 pb-4 text-center transition active:scale-[.98]">
              <Medal name={m.name} w={128} />
              <b className="text-[17px] leading-snug">{m.name}</b>
              {m.points > 0 && (
                <span className="flex items-center gap-1.5 font-bold">
                  <Art k="COIN" w={22} />
                  {fmt(m.points)}
                </span>
              )}
            </button>
          ))}
        </div>
      )}
      {tab === 0 && manage && (
        <div className="list">
          {achievements.map((a) => (
            <ManageRow key={a.id} name={a.name} sub={[a.points_awarded ? `${a.points_awarded} نقطة` : "", a.description].filter(Boolean).join("، ")} active={a.is_active} onEdit={() => setAchievementModal(a)} onToggle={() => toggleActiveAction("achievements", a.id, !a.is_active)} start={<Medal name={a.name} w={46} />} />
          ))}
          {badges.map((b) => (
            <ManageRow key={b.id} name={b.name} sub={b.description ?? "بلا نقاط"} active={b.is_active} onEdit={() => setBadgeModal(b)} onToggle={() => toggleActiveAction("badges", b.id, !b.is_active)} start={<Medal name={b.name} w={46} />} />
          ))}
          {!achievements.length && !badges.length && <p className="p-4 text-center">الأوسمة الثمانية جاهزة للمنح. ما تضيفه أنت يظهر هنا للتعديل.</p>}
        </div>
      )}
      {tab === 1 && (
        <div className="list">
          {flags
            .filter((f) => manage || f.is_active)
            .map((f) => {
              const s = SEVERITY[f.severity];
              const start = <Sq icon="علامة" fg={s.fg} bg={s.bg} />;
              return manage ? (
                <ManageRow key={f.id} name={f.name} sub={s.t} active={f.is_active} onEdit={() => setFlagModal(f)} onToggle={() => toggleActiveAction("flags", f.id, !f.is_active)} start={start} />
              ) : (
                <Row key={f.id} start={start} title={f.name} sub={[s.t, f.requires_action ? "تحتاج إجراء" : ""].filter(Boolean).join("، ")} onClick={() => setTarget({ kind: "flags", id: f.id, name: f.name, points: 0 })} end={<span className="pill">ضع العلامة</span>} />
              );
            })}
          {!flags.length && <p className="p-4 text-center">لا توجد علامات بعد. أضف مثلًا: تواصل مع ولي الأمر.</p>}
        </div>
      )}

      {achievementModal && <AchievementModal item={achievementModal === "new" ? null : achievementModal} onClose={() => setAchievementModal(null)} />}
      {badgeModal && <BadgeModal item={badgeModal} onClose={() => setBadgeModal(null)} />}
      {flagModal && <FlagModal item={flagModal === "new" ? null : flagModal} onClose={() => setFlagModal(null)} />}
      {target && <GrantSheet target={target} students={students} onClose={() => setTarget(null)} />}
    </main>
  );
}

function ManageRow({ name, sub, active, onEdit, onToggle, start }: { name: string; sub: string; active: boolean; onEdit: () => void; onToggle: () => void; start: React.ReactNode }) {
  return (
    <div className="li" style={active ? undefined : { opacity: 0.55 }}>
      {start}
      <span className="x">
        <b>{name}</b>
        {sub && <small>{sub}</small>}
      </span>
      <button type="button" className="lnk" onClick={onEdit}>
        عدّل
      </button>
      <button type="button" className="lnk" onClick={onToggle}>
        {active ? "أخفِ" : "أظهر"}
      </button>
    </div>
  );
}

function GrantSheet({ target, students, onClose }: { target: Target; students: PickStudent[]; onClose: () => void }) {
  const router = useRouter();
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string[] | null>(null);
  const flag = target.kind === "flags";
  const toggle = (id: string) =>
    setSel((s) => {
      const n = new Set(s);
      if (!n.delete(id)) n.add(id);
      return n;
    });
  const grant = async () => {
    setBusy(true);
    const ids = [...sel];
    const res =
      target.kind === "flags"
        ? { error: (await Promise.all(ids.map((id) => grantFlagAction(id, target.id!).catch(() => ({ error: "network" }))))).find((r) => r.error)?.error }
        : await grantMedalAction({ kind: target.kind, id: target.id, name: target.name, points: target.points }, ids).catch(() => ({ error: "network" }));
    setBusy(false);
    if (res.error) return void toast.error("لم يُحفظ، جرّب مرة أخرى");
    router.refresh();
    if (flag) {
      toast.success("وُضعت العلامة");
      onClose();
    } else setDone(ids);
  };
  return (
    <Sheet label={target.name} onClose={onClose}>
      {done ? (
        <div className="grid justify-items-center gap-3 text-center">
          <Medal name={target.name} w={180} />
          <b className="text-[24px]">مبارك!</b>
          <p>
            {done.length === 1 ? `نال ${students.find((s) => s.id === done[0])?.name} وسام «${target.name}»` : `نال وسام «${target.name}» ${nStudentsA(done.length)}`}
            {target.points > 0 && `، ومعه ${target.points} نقطة`}
          </p>
          <div className="flex w-full gap-2.5">
            {done.length === 1 && (
              <Link href={`/admin/printing?student=${done[0]}`} className="btn s flex-1">
                اطبع شهادته
              </Link>
            )}
            <button type="button" className="btn flex-1" onClick={onClose}>
              تم
            </button>
          </div>
        </div>
      ) : (
        <div className="grid gap-3">
          <div className="flex items-center gap-3">
            {!flag && <Medal name={target.name} w={64} />}
            <b className="flex-1 text-[21px]">{target.name}</b>
          </div>
          <StudentPicker students={students} selected={sel} onToggle={toggle} onWhite />
          <button type="button" className={`btn w ${flag ? "" : "g"}`} disabled={!sel.size || busy} onClick={grant}>
            {busy ? "لحظة" : sel.size ? `${flag ? "ضعها على" : "امنح"} ${nStudentsA(sel.size)}` : "اختر من يستحقه"}
          </button>
        </div>
      )}
    </Sheet>
  );
}

function DurationField({ defaultValue }: { defaultValue?: number | null }) {
  return (
    <div>
      <Label htmlFor="display_duration_days">مدة الظهور في القوائم والمتصدرين (بالأيام)</Label>
      <Input
        id="display_duration_days"
        name="display_duration_days"
        type="number"
        min={1}
        defaultValue={defaultValue ?? ""}
        placeholder="اتركه فارغاً ليظهر دائماً"
      />
      <p className="text-[12px] text-ink-faint mt-1">
        بعد انتهاء المدة يختفي من القوائم والمتصدرين تلقائياً، لكنه يبقى ظاهراً دائماً في صفحة الطالب وبوابة ولي الأمر.
      </p>
    </div>
  );
}

function AchievementModal({ item, onClose }: { item: Achievement | null; onClose: () => void }) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(upsertAchievementAction, null);
  useEffect(() => {
    if (state?.success) onClose();
  }, [state, onClose]);

  return (
    <Modal title={item ? "تعديل الوسام" : "وسام جديد"} onClose={onClose}>
      <form action={formAction} className="space-y-(--space-4)">
        {item && <input type="hidden" name="id" value={item.id} />}
        <div>
          <Label htmlFor="name">الاسم</Label>
          <Input id="name" name="name" required defaultValue={item?.name} />
        </div>
        <div>
          <Label htmlFor="description">الوصف</Label>
          <Textarea id="description" name="description" rows={2} defaultValue={item?.description ?? ""} />
        </div>
        <IconPicker name="icon" defaultValue={item?.icon} />
        <div>
          <Label htmlFor="points_awarded">النقاط مع الوسام</Label>
          <Input id="points_awarded" name="points_awarded" type="number" defaultValue={item?.points_awarded ?? 0} />
        </div>
        <DurationField defaultValue={item?.display_duration_days} />
        {state?.error && <p className="text-[13px] font-semibold text-danger">{state.error}</p>}
        <div className="flex justify-end gap-(--space-2)">
          <Button type="button" variant="ghost" onClick={onClose}>
            إلغاء
          </Button>
          <Button type="submit" disabled={pending}>
            حفظ
          </Button>
        </div>
      </form>
    </Modal>
  );
}

function BadgeModal({ item, onClose }: { item: Badge_ | null; onClose: () => void }) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(upsertBadgeAction, null);
  useEffect(() => {
    if (state?.success) onClose();
  }, [state, onClose]);

  return (
    <Modal title={item ? "تعديل الوسام" : "وسام جديد"} onClose={onClose}>
      <form action={formAction} className="space-y-(--space-4)">
        {item && <input type="hidden" name="id" value={item.id} />}
        <div>
          <Label htmlFor="name">الاسم</Label>
          <Input id="name" name="name" required defaultValue={item?.name} />
        </div>
        <div>
          <Label htmlFor="description">الوصف</Label>
          <Textarea id="description" name="description" rows={2} defaultValue={item?.description ?? ""} />
        </div>
        <IconPicker name="icon" defaultValue={item?.icon} />
        <DurationField defaultValue={item?.display_duration_days} />
        {state?.error && <p className="text-[13px] font-semibold text-danger">{state.error}</p>}
        <div className="flex justify-end gap-(--space-2)">
          <Button type="button" variant="ghost" onClick={onClose}>
            إلغاء
          </Button>
          <Button type="submit" disabled={pending}>
            حفظ
          </Button>
        </div>
      </form>
    </Modal>
  );
}

function FlagModal({ item, onClose }: { item: Flag | null; onClose: () => void }) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(upsertFlagAction, null);
  useEffect(() => {
    if (state?.success) onClose();
  }, [state, onClose]);

  return (
    <Modal title={item ? "تعديل العلامة" : "علامة جديدة"} onClose={onClose}>
      <form action={formAction} className="space-y-(--space-4)">
        {item && <input type="hidden" name="id" value={item.id} />}
        <div>
          <Label htmlFor="name">الاسم</Label>
          <Input id="name" name="name" required defaultValue={item?.name} />
        </div>
        <div>
          <Label htmlFor="description">الوصف</Label>
          <Textarea id="description" name="description" rows={2} defaultValue={item?.description ?? ""} />
        </div>
        <div>
          <Label htmlFor="severity">الخطورة</Label>
          <select
            id="severity"
            name="severity"
            defaultValue={item?.severity ?? "info"}
            className="h-11 w-full rounded-(--radius-sm) border border-line bg-surface-raised px-(--space-3) text-sm text-ink"
          >
            <option value="info">معلومة</option>
            <option value="warning">تنبيه</option>
            <option value="critical">حرجة</option>
          </select>
        </div>
        <label className="flex items-center gap-(--space-2) text-sm font-semibold text-ink">
          <input type="checkbox" name="requires_action" defaultChecked={item?.requires_action} className="h-5 w-5" />
          تتطلب إجراءً من الإدارة
        </label>
        <DurationField defaultValue={item?.display_duration_days} />
        {state?.error && <p className="text-[13px] font-semibold text-danger">{state.error}</p>}
        <div className="flex justify-end gap-(--space-2)">
          <Button type="button" variant="ghost" onClick={onClose}>
            إلغاء
          </Button>
          <Button type="submit" disabled={pending}>
            حفظ
          </Button>
        </div>
      </form>
    </Modal>
  );
}
