"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { circleStyle, circleTitle } from "@/lib/id/circles";
import { nStudents } from "@/lib/id/words";
import { Arch, Go, Head, Icon, Row, Section, Shamsa, ShamsaSmall, Sq } from "@/components/id/ui";
import { Chips, Sheet } from "@/components/id/controls";
import { HeadTools } from "@/components/layout/head-tools";
import { cancelExamAction, endExamAction, publishExamAction, reopenExamAction, setExamAction, setExamAttendanceAction } from "./actions";

interface Props {
  exam: { date: string; over: boolean; published?: boolean; label: string; started: boolean } | null;
  days: { date: string; label: string }[];
  circles: { id: string; name: string; total: number; done: number }[];
  results: { id: string; name: string; circleId: string | null; base: number; attendance: number }[];
}

export function ExamClient({ exam, days, circles, results: initial }: Props) {
  const [pending, start] = useTransition();
  const [pick, setPick] = useState(false);
  const [ask, setAsk] = useState<null | { title: string; text: string; ok: string; act: () => Promise<{ error?: string }>; said: string }>(null);
  const [results, setResults] = useState(initial);
  const [circle, setCircle] = useState(circles.find((c) => c.done)?.id ?? "");
  const run = (act: () => Promise<{ error?: string }>, said: string) =>
    start(async () => {
      const r = await act().catch(() => ({ error: "تعذّر الاتصال، جرّب مرة أخرى" }));
      if (r.error) toast.error(r.error);
      else {
        toast.success(said);
        setPick(false);
        setAsk(null);
      }
    });
  const done = results.length;
  const total = circles.reduce((a, c) => a + c.total, 0);
  const bump = async (id: string, d: number) => {
    const r = results.find((x) => x.id === id)!;
    const v = Math.max(0, Math.min(15, r.attendance + d));
    if (v === r.attendance) return;
    setResults((L) => L.map((x) => (x.id === id ? { ...x, attendance: v } : x)));
    const res = await setExamAttendanceAction(exam!.date, id, v).catch(() => ({ error: "x" }));
    if (res.error) {
      setResults((L) => L.map((x) => (x.id === id ? { ...x, attendance: r.attendance } : x)));
      toast.error("لم تُحفظ الدرجة، جرّب مرة أخرى");
    }
  };
  const how = (
    <Section title="كيف تُحسب الدرجة؟">
      <div className="list">
        {([["حفظ", "الحفظ 50", "خمسة أسئلة، ينقص الخطأ الجلي درجة واليسير نصفًا"], ["تجويد", "التجويد 20", "يضعها المعلم"], ["تكريم", "السلوك 15", "يضعها المعلم"], ["حاضر", "المواظبة 15", "تُحسب وحدها من سجل الحضور، وتستطيع تعديلها"]] as const).map(([i, t, s]) => (
          <Row key={t} start={<Sq icon={i} />} title={t} sub={s} />
        ))}
      </div>
    </Section>
  );

  let sub = "حدّد اليوم، والباقي على المعلمين";
  let body;
  if (!exam)
    body = (
      <div className="two">
        <div className="wcard grid justify-items-center gap-2 py-8 text-center">
          <Icon name="اختبار" size={72} />
          <b className="text-[24px]">متى الاختبار الشهري؟</b>
          <p>في ذلك اليوم يرى كل معلم الاختبار مكان التسميع.</p>
          <button type="button" className="btn mt-3 w-full max-w-[360px]" onClick={() => setPick(true)} disabled={!days.length}>
            {days.length ? "اختر اليوم" : "لا توجد أيام دراسة قادمة"}
          </button>
        </div>
        {how}
      </div>
    );
  else if (!exam.over && !exam.started) {
    sub = exam.label;
    body = (
      <div className="two">
        <div className="wcard grid justify-items-center gap-2 py-8 text-center">
          <Icon name="جدول" size={72} />
          <b className="text-[24px]">الاختبار {exam.label}</b>
          <p>تتحول شاشة كل معلم إلى الاختبار في ذلك اليوم وحدها.</p>
          <div className="mt-3 flex w-full max-w-[400px] gap-2.5">
            <button type="button" className="btn s flex-1" onClick={() => setPick(true)}>
              غيّر اليوم
            </button>
            <button type="button" className="btn r flex-1" onClick={() => setAsk({ title: "إلغاء الاختبار؟", text: "يعود المعلمون إلى التسميع المعتاد في ذلك اليوم.", ok: "ألغِ الاختبار", act: cancelExamAction, said: "أُلغي الاختبار" })}>
              ألغِه
            </button>
          </div>
        </div>
        {how}
      </div>
    );
  } else if (!exam.over) {
    sub = `الاختبار يجري، ${exam.label}`;
    body = (
      <>
        <div className="wcard">
          <b className="text-[21px]">
            اختُبر {done} من {total}
          </b>
          <div className="arches mt-4">
            {circles.slice(0, 7).map((c) => {
              const s = circleStyle(c.name);
              const q = c.total ? c.done / c.total : 0;
              const h = 60 + q * 80;
              return (
                <Link key={c.id} href={`/teacher?circle=${c.id}&day=${exam.date}`} aria-label={`${s.short}، ${c.done} من ${c.total}`}>
                  <span className="ar" style={{ height: h }}>
                    <Arch w={48} h={h} color={c.done ? s.color : "#C9D5C8"} />
                    <span className="in">
                      <Shamsa i={s.i} w={26} tone="w" />
                      {c.done}/{c.total}
                    </span>
                  </span>
                  {s.short}
                </Link>
              );
            })}
          </div>
        </div>
        <p className="my-4">كل معلم يرى الاختبار مكان التسميع. اضغط على حلقة لتدخل شاشتها. حين تنهيه تُجمع الدرجات وتُجهّز التقارير.</p>
        <div className="footb">
          <button type="button" className="btn" disabled={!done || pending} onClick={() => setAsk({ title: "إنهاء الاختبار؟", text: done < total ? `بقي ${nStudents(total - done)} لم يُختبروا. لن يستطيع المعلمون إدخال درجات بعد الإنهاء.` : "لن يستطيع المعلمون تعديل الدرجات بعد الإنهاء.", ok: "أنهِ الاختبار", act: endExamAction, said: "انتهى الاختبار، والنتائج جاهزة" })}>
            {done ? "أنهِ الاختبار" : "بانتظار أول طالب"}
          </button>
        </div>
      </>
    );
  } else {
    sub = `نتائج ${exam.label}، اختُبر ${nStudents(done)}`;
    const L = results.filter((r) => r.circleId === circle).sort((a, b) => b.base + b.attendance - a.base - a.attendance);
    body = (
      <>
        {exam.published && (
          <p className="note mb-4" style={{ background: "var(--grnl)" }}>
            <b>النتائج منشورة.</b> كل أب يرى تقرير ابنه في بوابته.
          </p>
        )}
        <div className="two">
          <Section title="درجة كل طالب">
            <Chips label="الحلقة" value={circle} onChange={setCircle} items={circles.filter((c) => c.done).map((c) => [c.id, <span key="x" className="flex items-center gap-1.5"><ShamsaSmall i={circleStyle(c.name).i} w={22} tone={c.id === circle ? "w" : "c"} />{circleStyle(c.name).short}</span>] as const)} />
            <div className="list mt-3">
              {L.map((r) => (
                <div key={r.id} className="li">
                  <Link href={`/admin/reports/view?scope=student&id=${r.id}&kind=exam`} className="x">
                    <b>{r.name}</b>
                    <small>المواظبة {r.attendance} من 15</small>
                  </Link>
                  {!exam.published && (
                    <>
                      <button type="button" className="sb2" aria-label={`أنقص مواظبة ${r.name}`} onClick={() => bump(r.id, -1)}>
                        −
                      </button>
                      <button type="button" className="sb2" aria-label={`زد مواظبة ${r.name}`} onClick={() => bump(r.id, 1)}>
                        +
                      </button>
                    </>
                  )}
                  <b className="w-12 text-center text-[21px]" style={{ color: "var(--leaf)" }}>
                    {r.base + r.attendance}
                  </b>
                </div>
              ))}
            </div>
          </Section>
          <div className="grid gap-[26px]">
            <Section title="التقارير">
              <div className="list">
                <Row start={<Sq icon="المجمع" />} title="تقرير المجمع" sub="متوسط كل حلقة" href="/admin/reports/view?scope=all&kind=exam" end={<Go />} />
                {circles
                  .filter((c) => c.done)
                  .map((c) => (
                    <Row key={c.id} start={<ShamsaSmall i={circleStyle(c.name).i} w={42} />} title={circleTitle(circleStyle(c.name).short)} sub={`اختُبر ${c.done}`} href={`/admin/reports/view?scope=circle&id=${c.id}&kind=exam`} end={<Go />} />
                  ))}
              </div>
            </Section>
            <div className="grid gap-2.5">
              {exam.published ? (
                <button type="button" className="btn s w" onClick={() => setPick(true)} disabled={!days.length}>
                  حدّد الاختبار القادم
                </button>
              ) : (
                <button type="button" className="lnk" onClick={() => run(reopenExamAction, "عاد الاختبار مفتوحًا للمعلمين")}>
                  أعد فتح الاختبار للمعلمين
                </button>
              )}
            </div>
          </div>
        </div>
        {!exam.published && (
          <div className="footb">
            <button type="button" className="btn" disabled={pending} onClick={() => setAsk({ title: "نشر النتائج؟", text: "يرى كل أب تقرير ابنه في بوابته. راجع المواظبة قبل النشر.", ok: "انشر النتائج", act: publishExamAction, said: "نُشرت النتائج لأولياء الأمور" })}>
              انشر النتائج لأولياء الأمور
            </button>
          </div>
        )}
      </>
    );
  }

  return (
    <>
      <Head title="الاختبار الشهري" sub={sub} actions={<HeadTools />} />
      <main className="pad">{body}</main>
      {pick && (
        <Sheet label="يوم الاختبار" onClose={() => setPick(false)}>
          <b className="text-[21px]">أي يوم؟</b>
          <div className="tiles mt-3">
            {days.map((d) => (
              <button key={d.date} type="button" className="tile" disabled={pending} style={{ minHeight: 58 }} onClick={() => run(() => setExamAction(d.date), `الاختبار ${d.label}`)}>
                <span>{d.label}</span>
              </button>
            ))}
          </div>
        </Sheet>
      )}
      {ask && (
        <Sheet label={ask.title} onClose={() => setAsk(null)} maxWidth="440px">
          <b className="text-[22px]">{ask.title}</b>
          <p className="mt-1">{ask.text}</p>
          <div className="mt-5 flex gap-2.5">
            <button type="button" className="btn flex-1" disabled={pending} onClick={() => run(ask.act, ask.said)}>
              {ask.ok}
            </button>
            <button type="button" className="btn s flex-1" onClick={() => setAsk(null)}>
              رجوع
            </button>
          </div>
        </Sheet>
      )}
    </>
  );
}
