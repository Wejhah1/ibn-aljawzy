"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Go, Icon, Row, Section, Sq } from "@/components/id/ui";
import { hijriDate } from "@/lib/date";
import { nDays, nStudents } from "@/lib/id/words";
import { NewSeason, type Now } from "./new-season";
import { SeasonActions } from "./season-actions";
import { STATE_LABEL, type Season } from "./state";

export function SeasonsPageClient({ seasons, now, startNew }: { seasons: Season[]; now: Now | null; startNew: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(startNew);
  const current = seasons.find((s) => s.status === "current");
  const close = () => {
    setOpen(false);
    if (startNew) router.replace("/admin/seasons");
  };
  const rows = (list: Season[]) => (
    <div className="list">
      {list.map((s) => (
        <Row key={s.id} href={`/admin/seasons/${s.id}`} start={<Sq icon="جدول" />} title={s.name} sub={`${hijriDate(s.start_date)} إلى ${hijriDate(s.end_date)}`} end={<Go />} />
      ))}
    </div>
  );
  const ready = seasons.filter((s) => s.state === "ready");
  const past = seasons.filter((s) => s.state === "past");

  return (
    <main className="pad">
      <div className="mx-auto grid max-w-[720px] gap-[26px]">
        {current && now ? (
          <section className="wcard grid gap-4" style={{ padding: 20 }}>
            <div>
              <small style={{ color: "var(--soft)" }}>{STATE_LABEL[current.state]}</small>
              <h2 className="text-[22px] font-bold leading-snug">{current.name}</h2>
              <p style={{ color: "var(--soft)" }}>
                {hijriDate(current.start_date)} إلى {hijriDate(current.end_date)}
              </p>
            </div>
            <div>
              <div className="h-3 overflow-hidden rounded-full" style={{ background: "var(--l)" }}>
                <div className="h-full rounded-full" style={{ background: "var(--c)", width: `${now.days ? (now.done / now.days) * 100 : 0}%` }} />
              </div>
              <p className="mt-2 text-[15px]">
                مضى {now.done} من {nDays(now.days)}، {nStudents(now.students)}
              </p>
            </div>
            <SeasonActions season={current} full={false} onNew={() => setOpen(true)} hasReady={ready.length > 0} />
          </section>
        ) : (
          <p className="wcard text-center">لا يوجد موسم حالي. ابدأ موسمًا ليُفتح التحضير والنقاط.</p>
        )}
        {ready.length > 0 && <Section title="جاهز للبدء">{rows(ready)}</Section>}
        {past.length > 0 && <Section title="المواسم السابقة">{rows(past)}</Section>}
        {current?.state !== "ended" && (
          <button type="button" className={`btn w ${current ? "o" : ""}`} onClick={() => setOpen(true)}>
            <Icon name="زائد" size={20} />
            موسم جديد
          </button>
        )}
      </div>
      {open && <NewSeason current={current ?? null} now={now} onClose={close} />}
    </main>
  );
}
