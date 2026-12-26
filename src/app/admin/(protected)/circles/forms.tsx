"use client";

import { useActionState, useEffect, useState } from "react";
import { toast } from "sonner";
import { circleStyle, isMorning } from "@/lib/id/circles";
import { Shamsa } from "@/components/id/ui";
import { createCircleAction, createGroupAction, updateCircleAction, updateGroupAction, type FormState } from "./actions";
import type { Circle, Group } from "./circles-page-client";

const TOKENS = [1, 2, 3, 4, 5, 6].map((n) => `group-${n}`);

function Field({ label, name, value, ltr, ...rest }: { label: string; name: string; value?: string | null; ltr?: boolean } & Omit<React.ComponentProps<"input">, "value" | "name">) {
  return (
    <label className="fld">
      {label}
      <input name={name} defaultValue={value ?? ""} autoComplete="off" {...(ltr && { dir: "ltr", style: { textAlign: "right" } })} {...rest} />
    </label>
  );
}

function useForm(action: (prev: FormState, data: FormData) => Promise<FormState>, onDone: () => void) {
  const [state, run, pending] = useActionState<FormState, FormData>(action, null);
  useEffect(() => {
    if (!state?.success) return;
    toast.success("حُفظ");
    onDone();
  }, [state, onDone]);
  const foot = (
    <>
      {state?.error && (
        <p className="note" role="alert">
          {state.error}
        </p>
      )}
      <button type="submit" className="btn w" disabled={pending}>
        {pending ? "لحظة" : "احفظ"}
      </button>
    </>
  );
  return { run, foot };
}

export function CircleForm({ circle, seasonId, onDone, onDelete }: { circle?: Circle; seasonId: string | null; onDone: () => void; onDelete?: () => void }) {
  const { run, foot } = useForm(circle ? updateCircleAction : createCircleAction, onDone);
  const [name, setName] = useState(circle?.name ?? "");
  const s = circleStyle(name);
  return (
    <form action={run} className="grid gap-4">
      <div className="flex items-center gap-3">
        <Shamsa i={s.i} w={56} />
        <span>
          <h2>{circle ? "تعديل الحلقة" : "حلقة جديدة"}</h2>
          <small className="block">{s.i < 0 ? "شعارها شعار المجمع" : isMorning(name) ? "لها قسمها وتقاريرها، ولا نقاط فيها" : `شعار حلقة ${s.short} ولونها`}</small>
        </span>
      </div>
      {circle ? <input type="hidden" name="id" value={circle.id} /> : <input type="hidden" name="season_id" value={seasonId ?? ""} />}
      <input type="hidden" name="color_token" value={circle?.color_token ?? "group-1"} />
      <label className="fld">
        اسم الحلقة
        <input name="name" required autoComplete="off" placeholder="مثل: حلقة الشيخ عبد العزيز بن باز" value={name} onChange={(e) => setName(e.target.value)} />
      </label>
      <Field label="اسم المعلم" name="teacher_name" value={circle?.teacher_name} />
      <Field label="جوال المعلم" name="teacher_phone" type="tel" ltr value={circle?.teacher_phone} placeholder="05xxxxxxxx" />
      <Field label="رابط الاجتماع، للدراسة عن بعد" name="meeting_url" type="url" ltr value={circle?.meeting_url} placeholder="https://meet.google.com/…" />
      <details open={!!circle?.leader_name}>
        <summary className="lnk cursor-pointer">قائد الحلقة، اختياري</summary>
        <div className="grid gap-4 pt-1">
          <Field label="اسم القائد" name="leader_name" value={circle?.leader_name} />
          <Field label="جوال القائد" name="leader_phone" type="tel" ltr value={circle?.leader_phone} placeholder="05xxxxxxxx" />
        </div>
      </details>
      {foot}
      {onDelete && (
        <button type="button" className="lnk justify-self-center" style={{ color: "var(--red)" }} onClick={onDelete}>
          احذف الحلقة
        </button>
      )}
    </form>
  );
}

export function GroupForm({ group, existing, onDone, onDelete }: { group?: Group; existing: number; onDone: () => void; onDelete?: () => void }) {
  const { run, foot } = useForm(group ? updateGroupAction : createGroupAction, onDone);
  const [color, setColor] = useState(group?.color_token ?? TOKENS[existing % TOKENS.length]);
  return (
    <form action={run} className="grid gap-4">
      <h2>{group ? "تعديل المجموعة" : "مجموعة جديدة"}</h2>
      {group && <input type="hidden" name="id" value={group.id} />}
      <input type="hidden" name="color_token" value={color} />
      <Field label="اسم المجموعة" name="name" required value={group?.name} placeholder="مثل: المتقنون" />
      <div role="group" aria-label="لونها" className="flex justify-between">
        {TOKENS.map((t, k) => (
          <button
            key={t}
            type="button"
            className="size-11 rounded-full"
            aria-label={`اللون ${k + 1}`}
            aria-pressed={t === color}
            style={{ background: `var(--color-${t}-fg)`, boxShadow: t === color ? "0 0 0 3px var(--bg), 0 0 0 6px var(--gold)" : undefined }}
            onClick={() => setColor(t)}
          />
        ))}
      </div>
      <Field label="اسم القائد، اختياري" name="leader_name" value={group?.leader_name} />
      <Field label="جوال القائد، اختياري" name="leader_phone" type="tel" ltr value={group?.leader_phone} placeholder="05xxxxxxxx" />
      {foot}
      {onDelete && (
        <button type="button" className="lnk justify-self-center" style={{ color: "var(--red)" }} onClick={onDelete}>
          احذف المجموعة
        </button>
      )}
    </form>
  );
}
