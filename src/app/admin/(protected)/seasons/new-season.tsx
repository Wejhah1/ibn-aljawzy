"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Modal } from "@/components/ui/modal";
import { Switch } from "@/components/id/controls";
import { nDays, nStudents } from "@/lib/id/words";
import { createSeasonAction } from "./actions";
import { SeasonFields, studyDays } from "./season-fields";
import type { Season } from "./state";

export interface Now {
  students: number;
  circles: number;
  days: number;
  done: number;
}

export function NewSeason({ current, now, onClose }: { current: Season | null; now: Now | null; onClose: () => void }) {
  const router = useRouter();
  const [v, setV] = useState({ name: "", start: "", end: "", off: current?.weekly_off_days ?? [5, 6] });
  const [circles, setCircles] = useState(true);
  const [points, setPoints] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<"now" | "later" | null>(null);
  const n = studyDays(v);
  const ok = v.name.trim() && n > 0;

  const create = async (go: boolean) => {
    setBusy(go ? "now" : "later");
    setError("");
    const r = await createSeasonAction({ ...v, circles, points, now: go }).catch(() => ({ error: "انقطع الاتصال. افتح صفحة المواسم وتأكد قبل أن تعيد." }));
    setBusy(null);
    if (r.error) {
      if (!("id" in r) || !r.id) return setError(r.error);
      // أُنشئ ولم يبدأ: نفتح صفحته، حتى لا يُنشأ مرة ثانية
      toast(r.error);
      return router.push(`/admin/seasons/${r.id}`);
    }
    if ("trial" in r && r.trial) {
      toast("البيانات سليمة. في نسخة التجربة لا يُنشأ موسم حقيقي");
      return onClose();
    }
    toast(go ? "بدأ الموسم الجديد" : "الموسم جاهز، ابدأه متى شئت");
    onClose();
    router.push(go ? "/admin" : "/admin/seasons");
  };

  return (
    <Modal title="موسم جديد" onClose={onClose}>
      <form
        className="grid gap-5"
        onSubmit={(e) => {
          e.preventDefault();
          create(true);
        }}
      >
        <SeasonFields v={v} set={setV} hint="مثال: الترم الثاني 1448" />
        {n > 0 && <p className="note">{nDays(n)} للدراسة، وتضيف الإجازات بعد إنشائه.</p>}
        {current && now && (
          <div className="grid gap-4 border-t pt-4" style={{ borderColor: "var(--line)" }}>
            <div className="flex items-center gap-3">
              <span className="flex-1 leading-snug">
                <b className="block">نقل الطلاب بحلقاتهم</b>
                <small style={{ color: "var(--soft)" }}>{circles ? `${nStudents(now.students)}، كل طالب في حلقته ومع معلمه` : `${nStudents(now.students)} بلا حلقات، وتوزعهم أنت`}</small>
              </span>
              <Switch on={circles} onChange={setCircles} label="نقل الطلاب بحلقاتهم" />
            </div>
            <div className="flex items-center gap-3">
              <span className="flex-1 leading-snug">
                <b className="block">إكمال النقاط الحالية</b>
                <small style={{ color: "var(--soft)" }}>{points ? "يبدأ كل طالب برصيده الحالي" : "يبدأ الجميع من الصفر"}</small>
              </span>
              <Switch on={points} onChange={setPoints} label="إكمال النقاط الحالية" />
            </div>
          </div>
        )}
        {error && (
          <p role="alert" className="font-bold" style={{ color: "var(--red)" }}>
            {error}
          </p>
        )}
        <div className="grid gap-2.5">
          <button type="submit" className="btn w" disabled={!ok || !!busy}>
            {busy === "now" ? "لحظة" : "ابدأه الآن"}
          </button>
          {current && (
            <>
              <button type="button" className="btn s w" disabled={!ok || !!busy} onClick={() => create(false)}>
                {busy === "later" ? "لحظة" : "جهّزه وابدأه لاحقًا"}
              </button>
              <p className="text-center text-[15px]" style={{ color: "var(--soft)" }}>
                حين يبدأ ينتهي «{current.name}»، وتبقى نتائجه وتقاريره محفوظة.
              </p>
            </>
          )}
        </div>
      </form>
    </Modal>
  );
}
