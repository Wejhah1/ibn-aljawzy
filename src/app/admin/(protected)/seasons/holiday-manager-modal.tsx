"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Modal } from "@/components/ui/modal";
import { Seg, Switch } from "@/components/id/controls";
import { hijriWeekday, todayRiyadh } from "@/lib/date";
import { nDaysA } from "@/lib/id/words";
import { getProgramDaysAction, markHolidayRangeAction, toggleHolidayAction, type ProgramDay } from "./actions";

export function HolidayManagerModal({ seasonId, start, end, onClose }: { seasonId: string; start: string; end: string; onClose: () => void }) {
  const today = todayRiyadh();
  const [days, setDays] = useState<ProgramDay[] | null>(null);
  const [view, setView] = useState<"next" | "all">(end < today ? "all" : "next");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => getProgramDaysAction(seasonId).then(setDays).catch(() => toast("تعذّر تحميل الأيام، أغلقها ثم افتحها")), [seasonId]);
  useEffect(() => {
    load();
  }, [load]);

  const addRange = async () => {
    setBusy(true);
    const r = await markHolidayRangeAction(seasonId, from, to || from, note.trim()).catch(() => ({ error: "x", count: 0, trial: false }));
    setBusy(false);
    if (r.error) return toast("تعذّر حفظ الإجازة، حاول مرة أخرى");
    toast(r.trial ? "في نسخة التجربة لا تُحفظ الإجازات" : r.count ? `أصبحت الإجازة ${nDaysA(r.count)}` : "ليس في هذه الفترة أيام دراسة");
    if (r.trial) return;
    setFrom("");
    setTo("");
    setNote("");
    load();
  };
  const toggle = async (d: ProgramDay) => {
    const set = (h: boolean) => setDays((L) => L?.map((x) => (x.id === d.id ? { ...x, is_holiday: h } : x)) ?? L);
    set(!d.is_holiday);
    const r = await toggleHolidayAction(d.id, !d.is_holiday).catch(() => ({ error: "x", trial: false }));
    if (r.error || r.trial) {
      set(d.is_holiday);
      toast(r.trial ? "في نسخة التجربة لا تُحفظ الإجازات" : "تعذّر الحفظ، حاول مرة أخرى");
    }
  };
  const shown = days?.filter((d) => view === "all" || d.day_date >= today);

  return (
    <Modal title="الأيام والإجازات" onClose={onClose}>
      <div className="grid gap-5">
        <form
          className="grid gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            addRange();
          }}
        >
          <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2">
            <label className="fld">
              من يوم
              <input type="date" min={start} max={end} value={from} onChange={(e) => setFrom(e.target.value)} />
            </label>
            <label className="fld">
              إلى يوم
              <input type="date" min={from || start} max={end} value={to} onChange={(e) => setTo(e.target.value)} />
            </label>
          </div>
          <label className="fld">
            السبب (اختياري)
            <input value={note} placeholder="اليوم الوطني" onChange={(e) => setNote(e.target.value)} />
          </label>
          <button type="submit" className="btn w" disabled={!from || (!!to && to < from) || busy}>
            {busy ? "جارٍ الحفظ" : "أضف إجازة"}
          </button>
        </form>
        <div className="grid gap-3">
          <Seg label="الأيام" items={[["next", "الأيام القادمة"], ["all", "كل الأيام"]] as const} value={view} onChange={setView} />
          {!shown ? (
            <p className="py-6 text-center" style={{ color: "var(--soft)" }}>
              لحظة
            </p>
          ) : shown.length === 0 ? (
            <p className="py-6 text-center" style={{ color: "var(--soft)" }}>
              انتهت أيام الموسم
            </p>
          ) : (
            <ul>
              {shown.map((d) => (
                <li key={d.id} className="flex min-h-14 items-center gap-3 border-t first:border-t-0" style={{ borderColor: "var(--line)" }}>
                  <span className="flex-1 leading-snug">
                    <b className="block">{hijriWeekday(d.day_date)}</b>
                    <small style={{ color: d.is_holiday ? "var(--red)" : "var(--soft)" }}>{d.is_holiday ? (d.note ? `إجازة، ${d.note}` : "إجازة") : "دراسة"}</small>
                  </span>
                  <Switch on={!d.is_holiday} onChange={() => toggle(d)} label={`${hijriWeekday(d.day_date)} يوم دراسة`} />
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </Modal>
  );
}
