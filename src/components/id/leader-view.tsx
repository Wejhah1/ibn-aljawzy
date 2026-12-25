"use client";

import { useState, type CSSProperties, type ReactNode } from "react";
import Link from "next/link";
import { circleStyle } from "@/lib/id/circles";
import { fmt } from "@/lib/id/words";
import { Arch, Art, Icon, Shamsa, ShamsaSmall } from "./ui";

export interface LeaderRow {
  id: string;
  /** الاسم كما يُعرض: مختصر للعامة */
  name: string;
  circle: string | null;
  points: number;
}
export interface CircleAvg {
  name: string;
  avg: number;
}

/** لوحة الصدارة على الجوال: محاريب الثلاثة الأوائل ثم القائمة، وسباق الحلقات بمتوسط الطالب */
export function LeaderView({ rows, circles, me, back, actions, children }: { rows: LeaderRow[]; circles: CircleAvg[]; me?: { row: LeaderRow; rank: number }; back?: string; actions?: ReactNode; children?: ReactNode }) {
  const [tab, setTab] = useState<0 | 1>(0);
  const [a, b, c] = rows;
  const started = (a?.points ?? 0) > 0;
  const line = (r: LeaderRow, rank: number, mine = false) => (
    <div key={r.id} className={`ldr${mine ? " me" : ""}`}>
      <b>{rank}</b>
      <ShamsaSmall i={circleStyle(r.circle).i} w={38} />
      <span className="x">
        <b className="text-[18px]">{r.name}</b>
        <small className="block">حلقة {circleStyle(r.circle).short}</small>
      </span>
      <b className="text-[19px]">{fmt(r.points)}</b>
      <Art k="COIN" w={24} />
    </div>
  );
  return (
    <div className="flex min-h-[inherit] flex-1 flex-col">
      <div className="ldh">
        <div className="bgs">
          <Art k="SH3" w={460} />
        </div>
        <div className="hb">
          {back && (
            <Link href={back} className="ib" style={{ background: "#2B5D49" }} aria-label="رجوع">
              <Icon name="رجوع" size={22} />
            </Link>
          )}
          <h1>الصدارة</h1>
          {actions}
          <div className="flex rounded-full p-1 text-[14px] font-bold" style={{ background: "#2B5D49" }} role="group" aria-label="نوع الترتيب">
            {(["الطلاب", "الحلقات"] as const).map((t, k) => (
              <button key={t} type="button" aria-pressed={tab === k} onClick={() => setTab(k as 0 | 1)} className="min-h-10 rounded-full px-4" style={tab === k ? { background: "var(--gold)", color: "var(--deep)" } : undefined}>
                {t}
              </button>
            ))}
          </div>
        </div>
        {!started ? (
          <div className="flex items-center gap-4 py-8">
            <Art k="COIN" w={72} />
            <p className="text-[20px] font-bold leading-normal">يبدأ السباق مع أول نقطة هذا الموسم</p>
          </div>
        ) : tab === 0 ? (
          <div className="ldp">
            {([[b, 196, "#C3DAC6"], [a, 236, "#DDB465"], [c, 172, "#D9A27A"]] as const).map(([r, h, color]) =>
              r ? (
                <div key={r.id} className="ar" style={{ "--h": h, "--w": "170px" } as CSSProperties}>
                  <Arch w={110} h={h} color={color} />
                  <div className="in">
                    <Shamsa i={circleStyle(r.circle).i} w={56} />
                    <b className="text-[19px]">{r.name}</b>
                    <span className="font-normal">{fmt(r.points)}</span>
                  </div>
                </div>
              ) : null
            )}
          </div>
        ) : (
          <div className="ldp">
            {circles.slice(0, 7).map((x, r) => {
              const s = circleStyle(x.name);
              const h = 226 - r * 14;
              return (
                <div key={x.name} className="ar" style={{ "--h": h, "--w": "84px" } as CSSProperties}>
                  <Arch w={48} h={h} color={s.color} />
                  <div className="in" style={{ color: "#fff", fontSize: 14 }}>
                    <Shamsa i={s.i} w={34} tone="w" />
                    <b className="mt-1.5 text-[18px]">{x.avg}</b>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
      <div className="ldl">
        {started && tab === 0 && rows.slice(3, me ? 8 : 10).map((r, k) => line(r, k + 4))}
        {started && tab === 0 && me && me.rank > 8 && (
          <>
            <div className="text-center font-bold leading-snug" aria-hidden>
              . . .
            </div>
            {line(me.row, me.rank, true)}
          </>
        )}
        {started &&
          tab === 1 &&
          circles.map((x, r) => {
            const s = circleStyle(x.name);
            return (
              <div key={x.name} className="ldr">
                <b>{r + 1}</b>
                <ShamsaSmall i={s.i} w={38} />
                <span className="x">
                  <b className="text-[18px]">{s.short}</b>
                  <small className="block">نقطة لكل طالب</small>
                </span>
                <b className="text-[19px]">{fmt(x.avg)}</b>
                <Art k="COIN" w={24} />
              </div>
            );
          })}
        {children}
      </div>
    </div>
  );
}
