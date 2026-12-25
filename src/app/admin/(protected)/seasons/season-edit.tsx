"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { hijriFull } from "@/lib/date";
import { updateSeasonAction } from "./actions";
import type { Season } from "./seasons-page-client";

const DAYS = ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];

export function SeasonEdit({ season, onClose, onArchive, onDelete }: { season: Season; onClose: () => void; onArchive?: () => void; onDelete: () => void }) {
  const [name, setName] = useState(season.name);
  const [start, setStart] = useState(season.start_date);
  const [end, setEnd] = useState(season.end_date);
  const [off, setOff] = useState<number[]>(season.weekly_off_days);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const offChanged = [...off].sort().join() !== [...season.weekly_off_days].sort().join();

  const save = async () => {
    setBusy(true);
    setError("");
    const r = await updateSeasonAction(season.id, { name, start, end, off }).catch(() => ({ error: "انقطع الاتصال، حاول مرة أخرى", added: 0, removed: 0, trial: false }));
    setBusy(false);
    if (r.error) return setError(r.error);
    const days = [r.added && `أيام أُضيفت: ${r.added}`, r.removed && `أيام حُذفت: ${r.removed}`].filter(Boolean).join("، ");
    toast(r.trial ? "التعديل سليم، ولا يُحفظ في نسخة التجربة" : days ? `حُفظ الموسم. ${days}` : "حُفظ الموسم");
    onClose();
  };

  return (
    <Modal title="تعديل الموسم" onClose={onClose}>
      <form
        className="space-y-(--space-4)"
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <div>
          <Label htmlFor="season_name">اسم الموسم</Label>
          <Input id="season_name" value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        {(
          [
            ["season_start", "أول يوم", start, setStart],
            ["season_end", "آخر يوم", end, setEnd],
          ] as const
        ).map(([id, label, value, set]) => (
          <div key={id}>
            <Label htmlFor={id}>{label}</Label>
            <Input id={id} type="date" value={value} onChange={(e) => set(e.target.value)} />
            {value && <p className="mt-1 text-[14px] text-ink-muted">{hijriFull(value)}</p>}
          </div>
        ))}
        <fieldset>
          <legend className="mb-(--space-2) text-[15px] font-medium text-ink">إجازة كل أسبوع</legend>
          <div className="flex flex-wrap gap-2">
            {DAYS.map((d, i) => (
              <button
                key={d}
                type="button"
                aria-pressed={off.includes(i)}
                onClick={() => setOff((o) => (o.includes(i) ? o.filter((x) => x !== i) : [...o, i]))}
                className={`min-h-11 rounded-full px-4 text-[14px] font-bold ${off.includes(i) ? "bg-brand text-on-brand" : "bg-brand-soft text-brand"}`}
              >
                {d}
              </button>
            ))}
          </div>
          {offChanged && <p className="mt-2 text-[14px] text-ink-muted">يسري على الأيام القادمة فقط، والأيام الماضية تبقى كما هي.</p>}
        </fieldset>
        {error && (
          <p role="alert" className="text-[14px] font-semibold text-danger">
            {error}
          </p>
        )}
        <Button type="submit" className="w-full" disabled={busy || !name.trim() || !start || !end}>
          {busy ? "جارِ الحفظ..." : "حفظ"}
        </Button>
      </form>
      <div className="mt-(--space-4) flex justify-center gap-2 border-t border-line pt-(--space-3)">
        {onArchive && (
          <Button size="sm" variant="ghost" onClick={onArchive}>
            إنهاء وأرشفة
          </Button>
        )}
        <Button size="sm" variant="ghost" className="text-danger" onClick={onDelete}>
          حذف الموسم
        </Button>
      </div>
    </Modal>
  );
}
