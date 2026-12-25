"use client";

import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { FAIL, RATES } from "@/lib/tasmee";
import { guessDir, MAX_PAGES, nPages, type Part, type PartIn } from "@/lib/plan";
import { endAfter, pagesBetween, type Dir, type Pos } from "@/lib/id/mushaf";
import { SURAHS, surahName } from "@/lib/id/surahs";
import { count } from "@/lib/id/words";
import { Icon } from "@/components/id/ui";
import { Sheet } from "@/components/id/controls";

export interface Start {
  at: Pos | null;
  dir: Dir;
}

/**
 * سؤال واحد لكل جزء: المطلوب منه معبّأ سلفًا من منهجه وتعويضه وآخر ما وقف عنده،
 * فالمعلم يسمع ثم يضغط التقدير، ولا يعدّل إلا إن اختلف شيء.
 */
export function RatePart({ part, name, plan, owe, start, was, onDone }: { part: Part; name: string; plan: number | null; owe: number; start: Start; was: PartIn | null; onDone: (v: PartIn | null) => void }) {
  const need = (plan ?? 0) + owe;
  const [p, setP] = useState(was?.p ?? (need || 1));
  const [from, setFrom] = useState<Pos | null>(was?.f ?? start.at);
  const [to, setTo] = useState<Pos | null>(() => was?.t ?? (start.at && endAfter(start.at, need || 1, start.dir)));
  const [dir, setDir] = useState<Dir>(start.dir);
  const [open, setOpen] = useState<"from" | "to" | null>(null);

  const amount = (v: number) => {
    const n = Math.max(0.5, Math.min(MAX_PAGES, v));
    setP(n);
    if (from) setTo(endAfter(from, n, dir));
  };
  const pick = (v: Pos) => {
    if (open === "from") {
      // بلا سجل سابق نقدّر الاتجاه من موضع السورة
      const d = start.at ? dir : guessDir(v[0]);
      setDir(d);
      setFrom(v);
      setTo(endAfter(v, p, d));
    } else if (from) {
      const n = pagesBetween(from, v);
      if (n === null) return void toast.error("هذه الآية قبل البداية");
      if (v[0] !== from[0]) setDir(v[0] > from[0] ? 1 : -1);
      setTo(v);
      setP(Math.min(MAX_PAGES, n));
    }
    setOpen(null);
  };
  const rate = (r: number) => {
    if (r !== FAIL && !from) {
      setOpen("from");
      return void toast("حدّد أولًا من أين بدأ");
    }
    onDone({ r, p, f: from, t: to });
  };
  const place = (k: "from" | "to", v: Pos | null) => (
    <button type="button" className="ps" disabled={k === "to" && !from} onClick={() => setOpen(k)}>
      <small>{k === "from" ? "من" : "إلى"}</small>
      {v ? (
        <>
          <b>{surahName(v[0])}</b>
          <span>الآية {v[1]}</span>
        </>
      ) : (
        <b style={{ color: "var(--soft)" }}>{k === "from" ? "اختر السورة" : "يُحسب وحده"}</b>
      )}
    </button>
  );

  return (
    <>
      <main className="qs step-f rp">
        <span>{name}</span>
        <h2 tabIndex={-1} className="outline-none">
          {part === "h" ? "الحفظ" : "المراجعة"}
        </h2>
        <section className="wcard mt-3 grid gap-4" style={{ padding: "18px 16px", borderRadius: 26 }}>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
            <b className="flex-1 text-[20px] leading-snug whitespace-nowrap">{need ? `المطلوب ${nPages(need)}` : "لم يوضع منهجه بعد"}</b>
            {owe > 0 && (
              <span className="flex gap-1.5">
                {!!plan && <span className="pill">منهجه {plan}</span>}
                <span className="pill" style={{ background: "var(--gold)", color: "var(--deep)" }}>
                  تعويض {owe}
                </span>
              </span>
            )}
          </div>
          <div className="flex items-center gap-3">
            <button type="button" className="sb2" aria-label="أنقص نصف وجه" disabled={p <= 0.5} onClick={() => amount(p - 0.5)}>
              −
            </button>
            <div className="min-w-0 flex-1 text-center" aria-live="polite">
              <Pages got={p} need={need} owe={owe} />
              <span className="mt-1.5 block text-[15px]">
                اليوم <b>{nPages(p)}</b>
              </span>
            </div>
            <button type="button" className="sb2" aria-label="زد نصف وجه" onClick={() => amount(p + 0.5)}>
              +
            </button>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            {place("from", from)}
            {place("to", to)}
          </div>
        </section>
        <div className="rt">
          {RATES.map((r, i) => (
            <button key={r} type="button" className={`r${i}`} aria-pressed={was?.r === i} onClick={() => rate(i)}>
              {r}
            </button>
          ))}
        </div>
        <button type="button" className="lnk mx-auto mt-2" onClick={() => onDone(null)}>
          {part === "h" ? "لم أسمع حفظه اليوم" : "لم أسمع مراجعته اليوم"}
        </button>
      </main>
      {open && <PosSheet title={open === "from" ? "من أين بدأ؟" : "أين وقف؟"} value={open === "from" ? from : to} onPick={pick} onClose={() => setOpen(null)} />}
    </>
  );
}

/** أوراق المصحف المطلوبة: التعويض أولًا بالذهبي ثم منهج اليوم، وتمتلئ بقدر ما يسمّع */
function Pages({ got, need, owe }: { got: number; need: number; owe: number }) {
  const n = Math.ceil(Math.max(got, need));
  if (n > 14)
    return (
      <span className="pbar">
        <i style={{ width: `${Math.min(100, (got / Math.max(got, need)) * 100)}%`, background: "var(--c)" }} />
      </span>
    );
  return (
    <span className="pgs" aria-hidden>
      {Array.from({ length: n }, (_, i) => (
        <span key={i} className={i < owe ? "pg o" : "pg"}>
          <i style={{ width: `${Math.max(0, Math.min(1, got - i)) * 100}%` }} />
        </span>
      ))}
    </span>
  );
}

const plain = (s: string) => s.replace(/[أإآ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي").replace(/\s/g, "");

/** السورة ثم الآية، بضغطتين */
function PosSheet({ title, value, onPick, onClose }: { title: string; value: Pos | null; onPick: (v: Pos) => void; onClose: () => void }) {
  const [surah, setSurah] = useState<number | null>(value?.[0] ?? null);
  const [q, setQ] = useState("");
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = box.current?.querySelector<HTMLElement>("[data-now]");
    if (el && box.current) box.current.scrollTop = el.offsetTop - box.current.clientHeight / 2 + el.clientHeight / 2;
  }, [surah]);
  const found = SURAHS.map(([s, c], i) => ({ s, c, n: i + 1 })).filter((x) => plain(x.s).includes(plain(q)) || String(x.n) === q.trim());
  return (
    <Sheet onClose={onClose} label={title}>
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2>{surah ? `سورة ${surahName(surah)}` : title}</h2>
        {surah && (
          <button type="button" className="btn s t" onClick={() => setSurah(null)}>
            غيّر السورة
          </button>
        )}
      </div>
      {surah ? (
        <div ref={box} className="relative max-h-[58dvh] overflow-y-auto">
          <p className="mb-2 text-[15px]">{title === "أين وقف؟" ? "إلى أي آية؟" : "من أي آية؟"}</p>
          <div className="ays">
            {Array.from({ length: SURAHS[surah - 1][1] }, (_, i) => {
              const on = value?.[0] === surah && value[1] === i + 1;
              return (
                <button key={i} type="button" data-now={on || undefined} aria-pressed={on} onClick={() => onPick([surah, i + 1])}>
                  {i + 1}
                </button>
              );
            })}
          </div>
        </div>
      ) : (
        <>
          <label className="srch mb-3">
            <Icon name="بحث" size={20} />
            <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="ابحث باسم السورة" enterKeyHint="search" />
          </label>
          <div ref={box} className="list relative max-h-[52dvh] overflow-y-auto!">
            {found.map((x) => (
              <button key={x.n} type="button" className="li" data-now={value?.[0] === x.n || undefined} onClick={() => setSurah(x.n)}>
                <span className="sq text-[16px] font-bold">{x.n}</span>
                <span className="x">
                  <b>{x.s}</b>
                </span>
                <small>{count(x.c, "آية", "آيتان", "آيات", "آية")}</small>
              </button>
            ))}
            {!found.length && <p className="p-5 text-center">لا سورة بهذا الاسم</p>}
          </div>
        </>
      )}
    </Sheet>
  );
}
