"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Art, Go, Row, Sq } from "@/components/id/ui";
import { levelOf } from "@/lib/id/levels";
import { fmt, nJuz } from "@/lib/id/words";
import { setJuzAction } from "../actions";

/** مستواه وأجزاؤه وبطاقته وتقاريره في أول الصفحة */
export function StudentLinks({ id, juz: first, points }: { id: string; juz: number | null; points: number }) {
  const [juz, setJuz] = useState(first);
  const [busy, setBusy] = useState(false);
  const step = async (d: number) => {
    const v = Math.max(0, Math.min(30, (juz ?? 0) + d));
    if (v === juz) return;
    const old = juz;
    setJuz(v);
    setBusy(true);
    const r = await setJuzAction(id, v).catch(() => ({ error: "تعذّر الاتصال، جرّب مرة أخرى" }));
    setBusy(false);
    if (r.error) {
      setJuz(old);
      toast.error(r.error);
    }
  };
  const lv = levelOf(points);
  return (
    <div className="mb-(--space-6) grid gap-3 md:grid-cols-2">
      <div className="list content-start">
        <Row start={<Art k="COIN" w={42} />} title={`${fmt(points)} نقطة`} sub={`المستوى ${lv.level}`} href="/admin/points" end={<Go />} />
        <div className="li">
          <Sq icon="حفظ" />
          <span className="x">
            <b>الأجزاء المحفوظة</b>
            <small>{juz === null ? "لم تُسجَّل بعد" : juz >= 30 ? "ختم القرآن" : juz ? nJuz(juz) : "في جزئه الأول"}</small>
          </span>
          <button type="button" className="sb2" aria-label="أنقص جزءًا" disabled={busy || !juz} onClick={() => step(-1)}>
            −
          </button>
          <b className="w-8 text-center text-[21px]">{juz ?? 0}</b>
          <button type="button" className="sb2" aria-label="زد جزءًا" disabled={busy || juz === 30} onClick={() => step(1)}>
            +
          </button>
        </div>
      </div>
      <div className="list content-start">
        <Row start={<Sq icon="بطاقة" />} title="بطاقته وشهاداته" href={`/admin/printing?tab=cards&student=${id}`} end={<Go />} />
        <Row start={<Sq icon="تقرير" />} title="تقريره" sub="الأسبوع والشهر" href={`/admin/reports/view?scope=student&id=${id}&kind=week`} end={<Go />} />
      </div>
    </div>
  );
}
