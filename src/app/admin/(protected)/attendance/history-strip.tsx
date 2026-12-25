"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Modal } from "@/components/ui/modal";
import { Icon, STATUS, STATUS_KEYS } from "@/components/id/ui";
import { hijriFull, hijriWeekday } from "@/lib/date";
import { getStudentAttendanceHistoryAction, type AttendanceHistoryEntry } from "./actions";

type Cell = AttendanceHistoryEntry & { off?: string };

/** أيام الموسم في شريط أفقي: ما مضى عن اليمين وما يأتي عن اليسار، ويُفتح واليوم في الوسط */
export function AttendanceHistoryModal({ seasonId, studentId, name, today, onClose }: { seasonId: string; studentId: string; name: string; today: string; onClose: () => void }) {
  const [entries, setEntries] = useState<AttendanceHistoryEntry[] | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let on = true;
    getStudentAttendanceHistoryAction(studentId, seasonId)
      .then((r) => on && setEntries(r))
      .catch(() => on && setFailed(true));
    return () => {
      on = false;
    };
  }, [studentId, seasonId]);

  return (
    <Modal title={`حضور ${name}`} onClose={onClose} maxWidth="640px">
      {failed ? (
        <p role="alert">تعذّر تحميل السجل، أغلقه ثم افتحه مرة أخرى.</p>
      ) : !entries ? (
        <p className="grid min-h-[270px] place-items-center" style={{ color: "var(--soft)" }}>
          لحظة
        </p>
      ) : entries.length === 0 ? (
        <p>لم تُضف أيام هذا الموسم بعد.</p>
      ) : (
        <Strip entries={entries} today={today} />
      )}
    </Modal>
  );
}

function Strip({ entries, today }: { entries: AttendanceHistoryEntry[]; today: string }) {
  const box = useRef<HTMLDivElement>(null);
  const mid = useRef<HTMLLIElement>(null);
  const [away, setAway] = useState(false);
  const cells = useMemo<Cell[]>(() => {
    const list: Cell[] = entries.map((e) => ({ ...e, off: e.holiday ? "إجازة" : undefined }));
    // الجمعة والسبت ليسا من أيام الموسم، فنضيف اليوم حتى يعرف المدير موضعه
    if (!list.some((e) => e.dayDate === today) && list[0].dayDate < today && list[list.length - 1].dayDate > today) {
      list.push({ dayDate: today, status: null, holiday: true, off: "لا حلقة" });
      list.sort((a, b) => a.dayDate.localeCompare(b.dayDate));
    }
    return list;
  }, [entries, today]);
  // قبل بداية الموسم نقف عند أول يوم، وبعد نهايته عند آخر يوم
  const focus = cells.find((c) => c.dayDate >= today)?.dayDate ?? cells[cells.length - 1].dayDate;

  const offset = useCallback(() => {
    const b = box.current!, m = mid.current!;
    return m.offsetLeft - (b.clientWidth - m.offsetWidth) / 2;
  }, []);
  useLayoutEffect(() => {
    box.current!.scrollLeft = offset();
  }, [offset]);
  const calm = () => (window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth");
  const move = (dir: 1 | -1) => box.current!.scrollBy({ left: dir * box.current!.clientWidth * 0.8, behavior: calm() });

  const study = entries.filter((e) => !e.holiday);
  const gone = study.filter((e) => e.dayDate <= today).length;
  return (
    <div>
      <p className="font-bold">{hijriFull(today)}</p>
      <p className="text-[15px]" style={{ color: "var(--soft)" }}>
        {gone === 0 ? "لم يبدأ الموسم بعد" : gone === study.length && study[gone - 1].dayDate < today ? "انتهت أيام الموسم" : `مضى ${gone} من ${study.length} يوم دراسة`}
      </p>
      <div className="mt-3 grid grid-cols-4 gap-2">
        {STATUS_KEYS.map((k) => (
          <div key={k} className="rounded-[14px] py-1.5 text-center" style={{ background: STATUS[k].bg, color: STATUS[k].fg }}>
            <b className="block text-[22px] leading-tight">{study.filter((e) => e.status === k).length}</b>
            <span className="text-[14px]">{STATUS[k].label}</span>
          </div>
        ))}
      </div>

      <div
        ref={box}
        tabIndex={0}
        role="region"
        aria-label="أيام الموسم"
        className="no-scrollbar relative -mx-(--space-4) mt-4 overflow-x-auto overscroll-x-contain px-(--space-4)"
        onScroll={() => setAway(Math.abs(box.current!.scrollLeft - offset()) > 120)}
      >
        <ol className="flex w-max gap-2 py-1">
          {cells.map((c) => {
            const now = c.dayDate === today;
            const later = c.dayDate > today;
            const s = c.status ? STATUS[c.status] : null;
            const [weekday, date] = hijriWeekday(c.dayDate).split(" ");
            return (
              <li
                key={c.dayDate}
                ref={c.dayDate === focus ? mid : undefined}
                aria-current={now ? "date" : undefined}
                className="flex w-[84px] flex-none flex-col items-center rounded-[18px] px-1 pt-2 pb-2.5 text-center"
                style={now ? { background: "var(--deep)", color: "#fff" } : { background: "var(--bg)", color: later ? "var(--soft)" : "var(--deep)" }}
              >
                <span className="text-[14px]">{now ? "اليوم" : weekday}</span>
                <b className="text-[18px] leading-snug">{date}</b>
                <span className="mt-2 grid h-11 w-11 place-items-center rounded-[14px]" style={s ? { background: s.bg, color: s.fg } : { boxShadow: `inset 0 0 0 2px ${now ? "rgb(255 255 255 / .35)" : "var(--l)"}` }}>
                  {s && <Icon name={s.icon} size={24} />}
                </span>
                <span className="mt-1.5 min-h-[21px] text-[14px]">{s?.label ?? c.off ?? (later ? "" : "بلا حالة")}</span>
              </li>
            );
          })}
        </ol>
      </div>

      <div className="mt-3 flex items-center justify-between gap-2">
        <button type="button" className="ib" style={{ background: "var(--l)" }} onClick={() => move(1)} aria-label="أيام أقدم">
          <span className="-scale-x-100">
            <Icon name="دخول" size={20} />
          </span>
        </button>
        <button type="button" className={`btn s t ${away ? "" : "invisible"}`} onClick={() => box.current!.scrollTo({ left: offset(), behavior: calm() })}>
          ارجع إلى اليوم
        </button>
        <button type="button" className="ib" style={{ background: "var(--l)" }} onClick={() => move(-1)} aria-label="أيام أحدث">
          <Icon name="دخول" size={20} />
        </button>
      </div>
    </div>
  );
}
