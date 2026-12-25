"use client";

import { useState, type ReactNode } from "react";
import { Art, Icon } from "@/components/id/ui";
import { Seg, Sheet } from "@/components/id/controls";
import { POINT_AMOUNTS, POINT_AMOUNTS_MINUS, POINT_REASONS_MINUS, POINT_REASONS_PLUS } from "@/lib/points";
import { nPoints } from "@/lib/id/words";
import { toEnglishDigits } from "@/lib/text";

export interface Award {
  /** سالب عند الخصم */
  points: number;
  reason: string;
}

// آخر اختيار يبقى جاهزًا للمرة التالية: غالبًا يُمنح طلاب متتابعون للسبب نفسه
let last: { neg: boolean; amount: number; why: string } = { neg: false, amount: 5, why: POINT_REASONS_PLUS[0] };

/** كم نقطة، ولماذا؟ بعد اختيار الطلاب */
export function AwardSheet({ who, onGive, onClose }: { who: ReactNode; onGive: (a: Award) => void; onClose: () => void }) {
  const [neg, setNeg] = useState(last.neg);
  const [amount, setAmount] = useState(last.amount);
  const [why, setWhy] = useState(last.why);
  const [ownAmount, setOwnAmount] = useState(false);
  const [ownWhy, setOwnWhy] = useState(false);
  const amounts: readonly number[] = neg ? POINT_AMOUNTS_MINUS : POINT_AMOUNTS;
  const reasons: readonly string[] = neg ? POINT_REASONS_MINUS : POINT_REASONS_PLUS;
  const ready = amount > 0 && (!ownWhy || why.trim());

  const flip = (v: boolean) => {
    setNeg(v);
    setAmount(5);
    setOwnAmount(false);
    setOwnWhy(false);
    setWhy((v ? POINT_REASONS_MINUS : POINT_REASONS_PLUS)[0]);
  };
  const give = () => {
    // السبب أو العدد المكتوب باليد لا يصير هو المختار في المرة القادمة
    last = { neg, amount: ownAmount ? 5 : amount, why: ownWhy ? reasons[0] : why };
    onGive({ points: neg ? -amount : amount, reason: why.trim().slice(0, 80) });
  };

  return (
    <Sheet label={neg ? "خصم نقاط" : "منح نقاط"} onClose={onClose}>
      <div className="mb-4 flex items-center gap-3">
        <Art k="COIN" w={44} />
        <h2 className="min-w-0 flex-1 leading-snug">{who}</h2>
        <button type="button" className="ib" style={{ background: "var(--l)" }} onClick={onClose} aria-label="إغلاق">
          <Icon name="إغلاق" size={20} />
        </button>
      </div>
      <Seg items={[[0, "منح"], [1, "خصم"]] as const} value={neg ? 1 : 0} onChange={(v) => flip(v === 1)} label="منح أو خصم" />

      <h3 className="mt-5 mb-2">كم نقطة؟</h3>
      <div className={`amg ${neg ? "neg" : ""}`} role="group" aria-label="عدد النقاط">
        {amounts.map((v) => (
          <button
            key={v}
            type="button"
            aria-pressed={!ownAmount && amount === v}
            onClick={() => {
              setAmount(v);
              setOwnAmount(false);
            }}
          >
            {v}
          </button>
        ))}
        {!neg && (
          <button
            type="button"
            className="text-[15px]!"
            aria-pressed={ownAmount}
            onClick={() => {
              setOwnAmount(true);
              setAmount(0);
            }}
          >
            غيره
          </button>
        )}
      </div>
      {ownAmount && (
        <input
          autoFocus
          className="inp text-center text-[22px]! font-bold!"
          inputMode="numeric"
          aria-label="عدد النقاط"
          placeholder="اكتب العدد"
          value={amount || ""}
          onChange={(e) => setAmount(Math.min(1000, Number(toEnglishDigits(e.target.value).replace(/\D/g, "")) || 0))}
        />
      )}

      <h3 className="mt-5 mb-2">لماذا؟</h3>
      <div className="flex flex-wrap gap-2" role="group" aria-label="السبب">
        {reasons.map((t) => (
          <button
            key={t}
            type="button"
            className="chip"
            aria-pressed={!ownWhy && why === t}
            onClick={() => {
              setWhy(t);
              setOwnWhy(false);
            }}
          >
            {t}
          </button>
        ))}
        <button
          type="button"
          className="chip"
          aria-pressed={ownWhy}
          onClick={() => {
            setOwnWhy(true);
            setWhy("");
          }}
        >
          سبب آخر
        </button>
      </div>
      {ownWhy && <input autoFocus className="inp" maxLength={80} aria-label="السبب" placeholder="اكتب السبب" value={why} onChange={(e) => setWhy(e.target.value)} />}

      <button type="button" className={`btn w mt-6 ${neg ? "" : "g"}`} style={{ minHeight: 58, fontSize: 18, ...(neg ? { background: "var(--red)" } : {}) }} disabled={!ready} onClick={give}>
        {amount > 0 ? `${neg ? "اخصم" : "امنح"} ${nPoints(amount)}` : "اكتب عدد النقاط"}
      </button>
    </Sheet>
  );
}
