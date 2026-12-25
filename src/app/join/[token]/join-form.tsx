"use client";

import { useEffect, useRef, useState } from "react";
import { AGES, MEMORIZED } from "@/lib/registration-options";
import { Arch, circleVars, Icon, Pattern, Shamsa } from "@/components/id/ui";
import { CIRCLES } from "@/lib/id/circles";
import { firstName } from "@/lib/id/words";
import { applyAction } from "./actions";

/** سؤال واحد في كل شاشة */
export function JoinForm({ token }: { token: string }) {
  // -1 الترحيب، 0..3 الأسئلة، 4 وصل الطلب
  const [step, setStep] = useState(-1);
  const [name, setName] = useState("");
  const [age, setAge] = useState<number | null>(null);
  const [memorized, setMemorized] = useState("");
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (step >= 0) box.current?.querySelector<HTMLElement>("input,h1")?.focus({ preventScroll: true });
  }, [step]);
  useEffect(() => {
    const pop = () => setStep((s) => (s > -1 && s < 4 ? s - 1 : s));
    window.addEventListener("popstate", pop);
    return () => window.removeEventListener("popstate", pop);
  }, []);
  const next = () => {
    window.history.pushState(null, "");
    setError("");
    setStep(step + 1);
  };
  const ok = step === 0 ? name.trim().split(/\s+/).length >= 2 && name.trim().length > 4 : /^05\d{8}$/.test(phone);
  const send = async () => {
    setBusy(true);
    const r = await applyAction(token, { name, age: age!, memorized, phone }).catch(() => ({ error: "لم يصل الطلب، تأكد من الاتصال ثم جرّب مرة أخرى" }));
    setBusy(false);
    if (r.error) return setError(r.error);
    setStep(4);
  };

  if (step === -1)
    return (
      <main className="flex flex-1 flex-col bg-white">
        <div className="min-h-[220px] flex-1" style={{ background: "url(/id/scene.svg) center bottom/cover" }} />
        <div className="mx-auto w-full max-w-[560px] px-6 pt-6 pb-[calc(24px+env(safe-area-inset-bottom))]">
          <h1 className="text-[36px] leading-[1.35] font-bold">سجّل ابنك في حلقات الطرباق</h1>
          <p className="mt-1.5">أربعة أسئلة قصيرة، ثم نرد عليك على جوالك.</p>
          <button type="button" className="btn w mt-6" style={{ minHeight: 60 }} onClick={next}>
            لنبدأ
          </button>
        </div>
      </main>
    );
  if (step === 4)
    return (
      <div className="full step-f" style={circleVars(CIRCLES[0])}>
        <Pattern i={0} />
        <div className="mh">
          <Arch w={200} h={224} color="#F6EFE2" />
          <Shamsa i={0} w={112} />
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
            setStep(0);
          }}
        >
          سجّل ابنًا آخر
        </button>
      </div>
    );
  const i = step + 0.5;
  return (
    <div ref={box} className="flex flex-1 flex-col" style={circleVars(CIRCLES[0])}>
      <div className="st">
        <button type="button" className="ib" style={{ background: "#fff", color: "var(--deep)" }} onClick={() => window.history.back()} aria-label="رجوع">
          <Icon name="رجوع" size={22} />
        </button>
        <div className="prog" role="progressbar" aria-valuemin={0} aria-valuemax={4} aria-valuenow={step + 1} aria-label="التقدم">
          <i style={{ width: `${(i / 4) * 100}%` }} />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/id/E0c.svg" alt="" style={{ right: `${(i / 4) * 100}%`, rotate: `${(-i / 4) * 360}deg` }} />
        </div>
      </div>
      <main className="qs step-f" key={step}>
        {step === 0 || step === 3 ? (
          <form
            className="flex flex-1 flex-col"
            onSubmit={(e) => {
              e.preventDefault();
              if (!ok || busy) return;
              if (step === 0) next();
              else void send();
            }}
          >
            <h1 className="text-[32px] leading-snug font-bold">{step ? "ما رقم جوالك؟" : "ما اسم ابنك؟"}</h1>
            <p>{step ? "عليه يصلك الرد وتقارير ابنك" : "اسمه الأول واسم العائلة"}</p>
            {step ? (
              <input className="binp" type="tel" inputMode="numeric" dir="ltr" style={{ textAlign: "right" }} maxLength={10} placeholder="05xxxxxxxx" aria-label="رقم الجوال" autoComplete="tel-national" value={phone} onChange={(e) => setPhone(e.target.value.replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).replace(/\D/g, ""))} />
            ) : (
              <input className="binp" maxLength={60} placeholder="مثل: محمد العتيبي" aria-label="اسم الابن" autoComplete="off" value={name} onChange={(e) => setName(e.target.value)} />
            )}
            {error && (
              <p className="note mt-4" role="alert">
                {error}
              </p>
            )}
            <button type="submit" className="btn w mt-auto" style={{ minHeight: 60 }} disabled={!ok || busy}>
              {busy ? "لحظة" : step ? "أرسل الطلب" : "التالي"}
            </button>
          </form>
        ) : step === 1 ? (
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
