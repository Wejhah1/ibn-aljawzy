"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Modal } from "@/components/ui/modal";
import { updateSeasonAction } from "./actions";
import { SeasonFields } from "./season-fields";
import type { Season } from "./state";

export function SeasonEdit({ season, onClose, onDelete }: { season: Season; onClose: () => void; onDelete: () => void }) {
  const [v, setV] = useState({ name: season.name, start: season.start_date, end: season.end_date, off: season.weekly_off_days });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const offChanged = [...v.off].sort().join() !== [...season.weekly_off_days].sort().join();

  const save = async () => {
    setBusy(true);
    setError("");
    const r = await updateSeasonAction(season.id, v).catch(() => ({ error: "انقطع الاتصال، حاول مرة أخرى", added: 0, removed: 0, trial: false }));
    setBusy(false);
    if (r.error) return setError(r.error);
    const days = [r.added && `أيام أُضيفت: ${r.added}`, r.removed && `أيام حُذفت: ${r.removed}`].filter(Boolean).join("، ");
    toast(r.trial ? "التعديل سليم، ولا يُحفظ في نسخة التجربة" : days ? `حُفظ الموسم. ${days}` : "حُفظ الموسم");
    onClose();
  };

  return (
    <Modal title="تعديل الموسم" onClose={onClose}>
      <form
        className="grid gap-5"
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <SeasonFields v={v} set={setV} />
        {offChanged && <p className="note">تغيير الإجازة الأسبوعية يسري على الأيام القادمة فقط.</p>}
        {error && (
          <p role="alert" className="font-bold" style={{ color: "var(--red)" }}>
            {error}
          </p>
        )}
        <button type="submit" className="btn w" disabled={busy || !v.name.trim() || !v.start || !v.end}>
          {busy ? "جارٍ الحفظ" : "حفظ"}
        </button>
        <button type="button" className="lnk justify-self-center" style={{ color: "var(--red)" }} onClick={onDelete}>
          حذف الموسم
        </button>
      </form>
    </Modal>
  );
}
