"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Modal } from "@/components/ui/modal";
import { Icon } from "@/components/id/ui";
import { deleteSeasonPermanentlyAction, endSeasonAction, startSeasonAction } from "./actions";
import { SeasonEdit } from "./season-edit";
import { HolidayManagerModal } from "./holiday-manager-modal";
import type { Season } from "./state";

type Ask = "end" | "start" | "delete";

/** أزرار الموسم حسب حاله. full: داخل صفحة الموسم. */
export function SeasonActions({ season: s, full = true, onNew, hasReady, gaps = [] }: { season: Season; full?: boolean; onNew?: () => void; hasReady?: boolean; /** أيام مضت بلا تحضير */ gaps?: string[] }) {
  const router = useRouter();
  const [sheet, setSheet] = useState<Ask | "edit" | "days" | null>(null);
  const [busy, setBusy] = useState(false);
  const close = () => setSheet(null);

  const run = async (f: () => Promise<{ error?: string; trial?: boolean }>, done: string, to?: string) => {
    setBusy(true);
    const r = await f().catch(() => ({ error: "انقطع الاتصال، حاول مرة أخرى", trial: false }));
    setBusy(false);
    if (r.error) return toast(r.error);
    close();
    toast(r.trial ? "في نسخة التجربة لا يتغيّر الموسم الحقيقي" : done);
    if (to && !r.trial) router.push(to);
  };
  const newSeason = (cls: string) =>
    onNew ? (
      <button type="button" className={`btn w ${cls}`} onClick={onNew}>
        ابدأ موسمًا جديدًا
      </button>
    ) : (
      <Link href="/admin/seasons?new=1" className={`btn w ${cls}`}>
        ابدأ موسمًا جديدًا
      </Link>
    );

  return (
    <div className="grid gap-2.5">
      {s.state === "ready" && (
        <button type="button" className="btn w" onClick={() => setSheet("start")}>
          ابدأ هذا الموسم
        </button>
      )}
      {s.state === "over" && (
        <button type="button" className="btn w" onClick={() => setSheet("end")}>
          أنهِ الموسم
        </button>
      )}
      {s.state === "ended" && !hasReady && newSeason("")}
      {!full && (
        <Link href={`/admin/seasons/${s.id}`} className="btn s w">
          النتائج والتقارير
        </Link>
      )}
      <div className="grid grid-cols-2 gap-2.5">
        <button type="button" className="btn s t" onClick={() => setSheet("edit")}>
          <Icon name="تعديل" size={18} />
          تعديل
        </button>
        <button type="button" className="btn s t" onClick={() => setSheet("days")}>
          <Icon name="جدول" size={18} />
          الإجازات
        </button>
      </div>
      {s.state === "on" && (
        <button type="button" className="lnk justify-self-center" onClick={() => setSheet("end")}>
          إنهاء الموسم
        </button>
      )}
      {s.state === "ended" && (
        <button type="button" className="lnk justify-self-center" disabled={busy} onClick={() => run(() => endSeasonAction(s.id, false), "عاد الموسم مفتوحًا، وعاد التحضير والنقاط")}>
          تراجع عن الإنهاء
        </button>
      )}
      {s.state === "past" && (
        <button type="button" className="lnk justify-self-center" onClick={() => setSheet("start")}>
          اجعله الموسم الحالي
        </button>
      )}

      {sheet === "end" && (
        <Confirm title="إنهاء الموسم" cta="أنهِ الموسم" busy={busy} onClose={close} onYes={() => run(() => endSeasonAction(s.id, true), "انتهى الموسم. الحمد لله على التمام")}>
          {gaps.length > 0 && (
            <p className="note">
              {gaps.length === 1 ? "يوم بلا تحضير" : "أيام بلا تحضير"}: {gaps.slice(0, 4).join("، ")}
              {gaps.length > 4 && ` و${gaps.length - 4} غيرها`}. حضّرها أولًا إن كانت فيها حلقات.
            </p>
          )}
          <p>يتوقف التحضير ومنح النقاط حتى يبدأ موسم جديد.</p>
          <p>تبقى الصدارة والنتائج والتقارير وبوابة الأهل كما هي، ولا يُحذف شيء. وتقدر تتراجع في أي وقت.</p>
        </Confirm>
      )}
      {sheet === "start" && (
        <Confirm title={s.state === "ready" ? "بدء الموسم" : "العودة إلى موسم سابق"} cta={s.state === "ready" ? "ابدأ الموسم" : "اجعله الحالي"} busy={busy} onClose={close} onYes={() => run(() => startSeasonAction(s.id), `«${s.name}» هو الموسم الحالي الآن`, "/admin")}>
          <p>يصبح «{s.name}» هو الموسم الحالي، ويُفتح فيه التحضير والنقاط.</p>
          <p>{s.carry ? "ينتقل إليه الطلاب كما هم الآن، والموسم الذي قبله تبقى نتائجه وتقاريره محفوظة." : "الموسم الحالي لا يُحذف منه شيء، ويصبح من المواسم السابقة."}</p>
        </Confirm>
      )}
      {sheet === "edit" && <SeasonEdit season={s} onClose={close} onDelete={() => setSheet("delete")} />}
      {sheet === "days" && <HolidayManagerModal seasonId={s.id} start={s.start_date} end={s.end_date} onClose={close} />}
      {sheet === "delete" && (
        <Confirm title="حذف الموسم نهائيًا" cta="احذفه نهائيًا" danger check="أفهم أن الحذف لا رجعة فيه" busy={busy} onClose={close} onYes={() => run(() => deleteSeasonPermanentlyAction(s.id).then((r) => (r.error ? { error: "تعذّر الحذف. الحذف للمدير فقط" } : r)), "حُذف الموسم", "/admin/seasons")}>
          <p>يُحذف «{s.name}» بحضوره ونقاطه ونتائجه وحلقاته، ولا يمكن استرجاعها.</p>
          <p>إن أردت إيقافه فقط فاختر «إنهاء الموسم».</p>
        </Confirm>
      )}
    </div>
  );
}

function Confirm({ title, cta, danger, check, busy, onYes, onClose, children }: { title: string; cta: string; danger?: boolean; check?: string; busy: boolean; onYes: () => void; onClose: () => void; children: ReactNode }) {
  const [sure, setSure] = useState(!check);
  return (
    <Modal title={title} onClose={onClose}>
      <div className="grid gap-3 leading-relaxed">
        {children}
        {check && (
          <label className="flex min-h-11 items-center gap-3 font-bold">
            <input type="checkbox" checked={sure} onChange={(e) => setSure(e.target.checked)} className="h-6 w-6" />
            {check}
          </label>
        )}
        <button type="button" className={`btn w mt-2 ${danger ? "r" : ""}`} disabled={busy || !sure} onClick={onYes}>
          {busy ? "لحظة" : cta}
        </button>
        <button type="button" className="btn s w" onClick={onClose}>
          إلغاء
        </button>
      </div>
    </Modal>
  );
}
