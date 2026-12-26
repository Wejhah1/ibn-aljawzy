"use client";

import { useEffect, useRef, useState } from "react";
import { AGES, MEMORIZED } from "@/lib/registration-options";
import { Arch, circleVars, Icon, Pattern, Shamsa } from "@/components/id/ui";
import { CIRCLES, circleStyle, shamsa, circleTitle } from "@/lib/id/circles";
import { firstName } from "@/lib/id/words";
import { CodeField, Resend } from "@/components/id/code-field";
import { applyAction, askCodeAction } from "./actions";

/** سؤال واحد في كل شاشة */
export function JoinForm({ token, circles, from }: { token: string; /** يختار منها، وفارغة إن كان التسجيل بلا حلقة */ circles: { id: string; name: string }[]; from?: string }) {
  // حلقة واحدة، أو جاء من صفحة حلقته: لا نسأله عنها
  const known = circles.length === 1 ? circles[0] : circles.find((c) => c.id === from);
  const steps = ["name", "age", "memorized", ...(circles.length && !known ? ["circle"] : []), "phone", "code"];
  const last = steps.length - 1;
  // -1 الترحيب، ثم الأسئلة، ثم وصل الطلب
  const [step, setStep] = useState(-1);
  const at = steps[step];
  const [circle, setCircle] = useState(known?.id ?? "");
  const look = circles.length && circle ? circleStyle(circles.find((c) => c.id === circle)?.name) : CIRCLES[0];
  const [name, setName] = useState("");
  const [age, setAge] = useState<number | null>(null);
  const [memorized, setMemorized] = useState("");
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [asked, setAsked] = useState(0);
  /** تعذّر إرسال الرمز، فنتيح الإرسال بدونه */
  const [skip, setSkip] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sms, setSms] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (step >= 0) box.current?.querySelector<HTMLElement>("input,h1")?.focus({ preventScroll: true });
  }, [step]);
  useEffect(() => {
    const pop = () => setStep((s) => (s > -1 && s <= last ? s - 1 : s));
    window.addEventListener("popstate", pop);
    return () => window.removeEventListener("popstate", pop);
  }, [last]);
  const next = () => {
    window.history.pushState(null, "");
    setError("");
    setSkip(false);
    setStep(step + 1);
  };
  const ok = at === "name" ? name.trim().split(/\s+/).length >= 2 && name.trim().length > 4 : at === "code" ? code.length === 6 : /^05\d{8}$/.test(phone);
  const ask = async () => {
    setBusy(true);
    setError("");
    const r = await askCodeAction(token, phone).catch(() => ({ note: "تأكد من الاتصال ثم جرّب مرة أخرى" }) as Awaited<ReturnType<typeof askCodeAction>>);
    if (r.ready) return send();
    setBusy(false);
    if (!r.sent) {
      setSkip(true);
      return setError(r.note ?? "تعذّر إرسال الرمز");
    }
    setCode("");
    setSms(!!r.sms);
    setAsked((n) => n + 1);
    if (at === "phone") next();
  };
  const send = async (withCode = false) => {
    setBusy(true);
    setError("");
    const r = await applyAction(token, { name, age: age!, memorized, phone, circle: circle || undefined, code: withCode ? code : undefined }).catch(() => ({ error: "لم يصل الطلب، تأكد من الاتصال ثم جرّب مرة أخرى" }));
    setBusy(false);
    if (r.error) return setError(r.error);
    setStep(last + 1);
  };

  if (step === -1)
    return (
      <main className="flex flex-1 flex-col bg-white">
        <div className="min-h-[220px] flex-1" style={{ background: "url(/id/scene.svg) center bottom/cover" }} />
        <div className="mx-auto w-full max-w-[560px] px-6 pt-6 pb-[calc(24px+env(safe-area-inset-bottom))]">
          <h1 className="text-[36px] leading-[1.35] font-bold">{known ? `سجّل ابنك في ${circleTitle(circleStyle(known.name).short)}` : "سجّل ابنك في حلقات الطرباق"}</h1>
          <p className="mt-1.5">{last === 4 ? "أربعة" : "خمسة"} أسئلة قصيرة، ثم نرد عليك على جوالك.</p>
          <button type="button" className="btn w mt-6" style={{ minHeight: 60 }} onClick={next}>
            لنبدأ
          </button>
        </div>
      </main>
    );
  if (step > last)
    return (
      <div className="full step-f" style={circleVars(look)}>
        <Pattern i={look.i} />
        <div className="mh">
          <Arch w={200} h={224} color="#F6EFE2" />
          <Shamsa i={look.i} w={112} />
        </div>
        <h1>وصلنا طلب {firstName(name)}</h1>
        <p>سنرد عليك على جوالك بإذن الله.</p>
        <button
          type="button"
          className="btn g mt-6 w-full max-w-[380px]"
          onClick={() => {
            setName("");
            setAge(null);
            setMemorized("");
            setCode("");
            setCircle(known?.id ?? "");
            setStep(0);
          }}
        >
          سجّل ابنًا آخر
        </button>
      </div>
    );
  const i = Math.min(step + 0.5, last - 0.2);
  return (
    <div ref={box} className="flex flex-1 flex-col" style={circleVars(look)}>
      <div className="st">
        <button type="button" className="ib" style={{ background: "#fff", color: "var(--deep)" }} onClick={() => window.history.back()} aria-label="رجوع">
          <Icon name="رجوع" size={22} />
        </button>
        <div className="prog" role="progressbar" aria-valuemin={0} aria-valuemax={last} aria-valuenow={Math.min(step + 1, last)} aria-label="التقدم">
          <i style={{ width: `${(i / last) * 100}%` }} />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={shamsa(look.i)} alt="" style={{ right: `${(i / last) * 100}%`, rotate: `${(-i / last) * 360}deg` }} />
        </div>
      </div>
      <main className="qs step-f" key={step}>
        {at === "name" || at === "phone" || at === "code" ? (
          <form
            className="flex flex-1 flex-col"
            onSubmit={(e) => {
              e.preventDefault();
              if (!ok || busy) return;
              if (at === "name") next();
              else void (at === "phone" ? ask() : send(true));
            }}
          >
            <h1 className="text-[32px] leading-snug font-bold">{at === "code" ? "اكتب الرمز" : at === "phone" ? "ما رقم جوالك؟" : "ما اسم ابنك؟"}</h1>
            <p>
              {at === "code" ? (
                <>
                  أرسلناه في {sms ? "رسالة نصية" : "واتساب"} إلى <span dir="ltr">{phone}</span>
                </>
              ) : at === "phone" ? (
                "عليه يصلك الرد وتقارير ابنك"
              ) : (
                "اسمه الأول واسم العائلة"
              )}
            </p>
            {at === "code" ? (
              <CodeField value={code} onChange={setCode} />
            ) : at === "phone" ? (
              <input className="binp" type="tel" inputMode="numeric" dir="ltr" style={{ textAlign: "right" }} maxLength={10} placeholder="05xxxxxxxx" aria-label="رقم الجوال" autoComplete="tel-national" value={phone} onChange={(e) => setPhone(e.target.value.replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).replace(/\D/g, ""))} />
            ) : (
              <input className="binp" maxLength={60} placeholder="مثل: محمد العتيبي" aria-label="اسم الابن" autoComplete="off" value={name} onChange={(e) => setName(e.target.value)} />
            )}
            {error && (
              <p className="note mt-4" role="alert">
                {error}
              </p>
            )}
            {at === "code" && (
              <div className="mt-3">
                <Resend key={asked} busy={busy} onClick={ask} />
              </div>
            )}
            {(at === "code" || (at === "phone" && skip)) && (
              <button type="button" className="lnk mt-auto min-h-11 self-center" disabled={busy} onClick={() => void send()}>
                {at === "code" ? "لم يصلني الرمز، أرسل الطلب بدونه" : "أرسل الطلب بدون رمز"}
              </button>
            )}
            <button type="submit" className={`btn w ${at === "code" || (at === "phone" && skip) ? "mt-2" : "mt-auto"}`} style={{ minHeight: 60 }} disabled={!ok || busy}>
              {busy ? "لحظة" : at === "code" ? "أرسل الطلب" : at === "phone" && skip ? "جرّب الرمز مرة أخرى" : "التالي"}
            </button>
          </form>
        ) : at === "age" ? (
          <>
            <h1 tabIndex={-1} className="text-[32px] leading-snug font-bold outline-none">
              كم عمره؟
            </h1>
            <div className="num">
              {AGES.map((n) => (
                <button key={n} type="button" className={age === n ? "on" : ""} onClick={() => { setAge(n); next(); }}>
                  {n}
                </button>
              ))}
            </div>
          </>
        ) : at === "circle" ? (
          <>
            <h1 tabIndex={-1} className="text-[32px] leading-snug font-bold outline-none">
              في أي حلقة تريده؟
            </h1>
            <div className="cts mt-5">
              {circles.map((c) => {
                const s = circleStyle(c.name);
                return (
                  <button key={c.id} type="button" className="ct" style={{ background: s.tint, color: s.color, boxShadow: circle === c.id ? `inset 0 0 0 3px ${s.color}` : undefined, minHeight: 150 }} onClick={() => { setCircle(c.id); next(); }}>
                    <Shamsa i={s.i} w={76} style={{ marginBottom: 8 }} />
                    <b>{s.short}</b>
                  </button>
                );
              })}
            </div>
          </>
        ) : (
          <>
            <h1 tabIndex={-1} className="text-[32px] leading-snug font-bold outline-none">
              كم يحفظ؟
            </h1>
            <div className="opt m">
              {MEMORIZED.map((o) => (
                <button key={o} type="button" className={memorized === o ? "on" : ""} onClick={() => { setMemorized(o); next(); }}>
                  {o}
                </button>
              ))}
            </div>
          </>
        )}
      </main>
    </div>
  );
}
