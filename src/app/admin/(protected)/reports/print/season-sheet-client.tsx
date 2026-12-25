"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { hijriShort, hijriWeekday } from "@/lib/date";
import { circleRef, circleStyle } from "@/lib/id/circles";
import { BANDS, circlesOf, inBand, pct, rateOf, scoreOf, seasonSheets, TASMEE_BANDS, type SeasonRow } from "@/lib/id/list-boards";
import { count, fmt, nDays, nStudents } from "@/lib/id/words";
import { BoardActions, BoardView } from "@/components/id/board";
import { Chips, Seg } from "@/components/id/controls";
import { circleVars, Go, Icon, Section, ShamsaSmall } from "@/components/id/ui";

export type SortKey = "circle" | "name" | "points" | "attendance" | "absent" | "tasmee" | "unheard";
type View = "days" | "tasmee" | "paper";
const TASMEE_SORTS = [
  ["circle", "حسب الحلقة"],
  ["tasmee", "الأعلى تسميعًا"],
  ["unheard", "الأقل تسميعًا"],
  ["points", "الأعلى نقاطًا"],
  ["name", "حسب الاسم"],
] as const;
const SORTS = [
  ["circle", "حسب الحلقة"],
  ["points", "الأعلى نقاطًا"],
  ["attendance", "الأعلى حضورًا"],
  ["absent", "الأكثر غيابًا"],
  ["name", "حسب الاسم"],
] as const;
const TITLES: Record<SortKey, string> = { circle: "كل الطلاب", name: "كل الطلاب", points: "الأعلى نقاطًا", attendance: "الأعلى حضورًا", absent: "الأكثر غيابًا", tasmee: "الأعلى تسميعًا", unheard: "الأقل تسميعًا" };
const byName = (a: SeasonRow, b: SeasonRow) => a.name.localeCompare(b.name, "ar");
const rank = (r: SeasonRow) => {
  const i = circleStyle(r.circle).i;
  return i < 0 ? 99 : i;
};
const ORDER: Record<SortKey, (a: SeasonRow, b: SeasonRow) => number> = {
  name: byName,
  circle: (a, b) => rank(a) - rank(b) || (a.circle ?? "").localeCompare(b.circle ?? "", "ar") || byName(a, b),
  points: (a, b) => b.points - a.points || byName(a, b),
  attendance: (a, b) => (b.rate ?? -1) - (a.rate ?? -1) || b.present - a.present || byName(a, b),
  tasmee: (a, b) => (scoreOf([b]) ?? -1) - (scoreOf([a]) ?? -1) || b.heard - a.heard || byName(a, b),
  unheard: (a, b) => a.heard - b.heard || (scoreOf([a]) ?? 0) - (scoreOf([b]) ?? 0) || byName(a, b),
  absent: (a, b) => b.absent - a.absent || (a.rate ?? 101) - (b.rate ?? 101) || byName(a, b),
};
const plain = (s: string) => s.replace(/[أإآ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي").toLowerCase();

/** وردة الثلاثين كما في تقارير الهوية: تمتلئ بقدر النسبة */
function Wheel({ rate, color, tint, unit = "%", label = "الحضور" }: { rate: number | null; color: string; tint: string; unit?: string; label?: string }) {
  const n = Math.round((rate ?? 0) * 0.3);
  return (
    <div className="relative mx-auto aspect-square w-full max-w-[190px] shrink-0">
      <svg viewBox="20 20 360 360" className="h-full w-full" aria-hidden>
        {Array.from({ length: 30 }, (_, i) => (
          <path key={i} transform={`rotate(${i * 12} 200 200)`} d="M200 26C214 46 217 74 211 104L200 118L189 104C183 74 186 46 200 26Z" fill={i < n ? color : tint} />
        ))}
      </svg>
      <div className="absolute inset-0 grid place-content-center text-center leading-tight">
        {rate === null ? (
          <b className="text-[17px]">لم يُسجّل</b>
        ) : (
          <>
            <b className="text-[34px]" style={{ color }}>
              {rate}
              {unit}
            </b>
            <span className="text-[14px]">{label}</span>
          </>
        )}
      </div>
    </div>
  );
}

export function SeasonSheetClient({
  season,
  seasonParam,
  from,
  to,
  days,
  week,
  month,
  groups,
  rows,
  initial,
}: {
  season: { id: string; name: string; past: boolean; first: string; last: string };
  /** يُحمل في الروابط حين يُعرض موسم سابق */
  seasonParam: string;
  from: string;
  to: string;
  days: number;
  week: string | null;
  month: string | null;
  groups: { id: string; name: string }[];
  rows: SeasonRow[];
  initial: { circle: string; group: string; sort: SortKey; view: View };
}) {
  const router = useRouter();
  const [circle, setCircle] = useState(initial.circle);
  const [group, setGroup] = useState(initial.group);
  const [sort, setSort] = useState<SortKey>(initial.sort);
  const [view, setView] = useState<View>(initial.view);
  const paper = view === "paper";
  const tasmee = view === "tasmee";
  const bands = tasmee ? TASMEE_BANDS : BANDS;
  const [band, setBand] = useState("");
  const [find, setFind] = useState("");
  const [dates, setDates] = useState({ from, to });

  const whole = from === season.first && to === season.last;
  const now = whole ? "all" : to === season.last && from === week ? "week" : to === season.last && from === month ? "month" : "own";
  const [own, setOwn] = useState(now === "own");

  const params = (o: Partial<Record<"circle" | "group" | "sort" | "view" | "from" | "to", string>>) => {
    const all: Record<string, string> = { season: seasonParam, from: whole ? "" : from, to: whole ? "" : to, circle, group, sort: sort === "circle" ? "" : sort, view: view === "days" ? "" : view, ...o };
    const s = new URLSearchParams(Object.entries(all).filter(([, v]) => v)).toString();
    return `/admin/reports/print${s ? `?${s}` : ""}`;
  };
  /** يبقى الاختيار في الرابط، فيعود المدير من صفحة الطالب إلى مكانه */
  const keep = (o: Parameters<typeof params>[0]) => window.history.replaceState(null, "", params(o));
  const pickCircle = (v: string) => {
    setCircle(v);
    setBand("");
    keep({ circle: v });
  };
  const pickSort = (v: SortKey) => {
    setSort(v);
    keep({ sort: v === "circle" ? "" : v });
  };
  const pickView = (v: View) => {
    setView(v);
    setBand("");
    // ترتيب لا معنى له في العرض الآخر يرجع إلى ترتيب الحلقات، والورقة تبقى على ما اختير
    const fits = v === "paper" || (v === "tasmee" ? TASMEE_SORTS : SORTS).some(([k]) => k === sort);
    if (!fits) setSort("circle");
    keep({ view: v === "days" ? "" : v, ...(fits ? {} : { sort: "" }) });
  };
  const pickPeriod = (k: string) => {
    if (k === "own") return setOwn(true);
    setOwn(false);
    if (k !== now) router.replace(params(k === "all" ? { from: "", to: "" } : { from: (k === "week" ? week : month)!, to: season.last }), { scroll: false });
  };

  const inGroup = useMemo(() => rows.filter((r) => !group || r.groupId === group), [rows, group]);
  const circles = useMemo(() => circlesOf(inGroup), [inGroup]);
  const scope = useMemo(() => inGroup.filter((r) => !circle || r.circleId === circle).sort(ORDER[sort]), [inGroup, circle, sort]);
  const shown = useMemo(() => {
    const w = plain(find.trim());
    return scope.filter((r) => inBand(r, band, tasmee) && (!w || plain(r.name).includes(w) || r.code.includes(w)));
  }, [scope, band, find, tasmee]);

  const mine = circle ? scope[0]?.circle ?? circles.find((c) => c.id === circle)?.name : null;
  const c = circleRef(mine);
  const rate = tasmee ? scoreOf(scope) : rateOf(scope);
  const heard = scope.reduce((n, r) => n + r.heard, 0);
  const shownCircles = tasmee ? [...circles].sort((a, b) => (b.score ?? -1) - (a.score ?? -1)) : circles;
  const sum = (k: "late" | "excused" | "absent" | "points") => scope.reduce((n, r) => n + r[k], 0);
  const period = from === to ? hijriWeekday(from) : `من ${hijriShort(from)} إلى ${hijriShort(to)}`;
  const groupName = groups.find((g) => g.id === group)?.name;
  const boards = useMemo(
    () => seasonSheets({ season: season.name, period, days, rows: scope, byCircle: sort === "circle", title: groupName ? `مجموعة ${groupName}` : TITLES[sort], note: whole ? "المستأذن لا يُحسب غيابه عليه" : "النقاط رصيد الطالب في الموسم كله" }),
    [season.name, period, days, scope, sort, groupName, whole]
  );
  const file = `كشف ${mine ? c.short : season.name}`;
  const periods = [["all", "الموسم كله"], ...(month ? [["month", "هذا الشهر"]] : []), ...(week ? [["week", "هذا الأسبوع"]] : []), ["own", now === "own" ? period : "تاريخ آخر"]] as [string, string][];

  return (
    <main className="pad print:p-0 print:max-w-none" style={circleVars(c)}>
      <style>{`@media print{@page{size:794px 1123px;margin:0}html,body{background:#fff!important}.sheet-print *{-webkit-print-color-adjust:exact;print-color-adjust:exact}.sheet-print>div{break-after:page}.sheet-print>div:last-child{break-after:auto}}`}</style>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 print:hidden">
        <Chips label="الفترة" items={periods} value={own ? "own" : now} onChange={pickPeriod} />
        {own && (
          <form
            className="wcard flex flex-wrap items-end gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              const [a, b] = [dates.from, dates.to].sort();
              router.replace(params({ from: a, to: b }), { scroll: false });
            }}
          >
            {(["from", "to"] as const).map((k) => (
              <label key={k} className="fld min-w-[140px] flex-1">
                {k === "from" ? "من يوم" : "إلى يوم"}
                <input type="date" required min={season.first} max={season.last} value={dates[k]} onChange={(e) => setDates({ ...dates, [k]: e.target.value })} />
              </label>
            ))}
            <button className="btn">اعرض</button>
          </form>
        )}
        <Chips
          label="الحلقة"
          value={circle}
          onChange={pickCircle}
          items={[["", "كل الحلقات"], ...[...circles].filter((x) => x.id).sort((a, b) => (a.ref.i < 0 ? 99 : a.ref.i) - (b.ref.i < 0 ? 99 : b.ref.i)).map((x) => [x.id!, <ChipName key={x.id} i={x.ref.i} on={x.id === circle} name={x.ref.short} />] as const)]}
        />
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center">
        {groups.length > 0 && (
          <label className="fld [&>select]:mt-0 lg:w-[260px]">
            <span className="sr-only">المجموعة</span>
            <select
              value={group}
              onChange={(e) => {
                setGroup(e.target.value);
                keep({ group: e.target.value });
              }}
            >
              <option value="">كل المجموعات</option>
              {groups.map((g) => (
                <option key={g.id} value={g.id}>
                  مجموعة {g.name}
                </option>
              ))}
            </select>
          </label>
        )}
        <div className="mx-auto w-full max-w-[420px] lg:mx-0">
          <Seg
            label="طريقة العرض"
            value={view}
            onChange={pickView}
            items={[
              ["days", "الحضور"],
              ["tasmee", "التسميع"],
              ["paper", "الورقة"],
            ]}
          />
        </div>
          {boards.length > 0 && <BoardActions boards={boards} name={file} className="ms-auto hidden! w-[320px] lg:flex!" />}
        </div>

        {!scope.length ? (
          <p className="wcard text-center">لا طلاب بهذا الاختيار.</p>
        ) : paper ? (
          <>
            <p className="text-center">
              {boards.length === 1 ? "ورقة واحدة" : count(boards.length, "ورقة", "ورقتان", "ورقات", "ورقة")}
              {boards.length > 1 && sort === "circle" && !circle && "، الأولى خلاصة وبعدها كل حلقة في ورقتها"}
            </p>
            <div className={`grid gap-5 ${boards.length > 1 ? "md:grid-cols-2" : "mx-auto w-full max-w-[794px]"}`}>
              {boards.map((b, k) => (
                <BoardView key={k} board={b} className="rounded-[14px] bg-white shadow-[0_0_0_1px_var(--line)]" />
              ))}
            </div>
          </>
        ) : tasmee && !heard ? (
          <div className="wcard text-center" style={{ padding: "34px 20px" }}>
            <b className="block text-[19px]">لا تسميع في هذه الفترة</b>
            <p>يظهر هنا تلقائيًا متى سجّله المعلم من شاشته.</p>
          </div>
        ) : (
          <div className="grid grid-cols-[minmax(0,1fr)] gap-[26px]">
            <div className="two">
              <div className="wcard flex flex-col items-center gap-4 sm:flex-row sm:gap-6" style={{ padding: 20 }}>
                <Wheel rate={rate} color={c.color} tint={c.tint} {...(tasmee ? { unit: "", label: "من 100" } : {})} />
                <div className="w-full min-w-0 flex-1">
                  <h2>{mine ? `حلقة ${c.name}` : groupName ? `مجموعة ${groupName}` : "المجمع كله"}</h2>
                  <p>{`${season.name}، ${period}، ${nDays(days)}`}</p>
                  <dl className="mt-3 grid grid-cols-2 gap-2">
                    {tasmee ? (
                      <>
                        <Num v={String(scoreOf(scope, "h") ?? "لا يوجد")} t="معدل الحفظ" />
                        <Num v={String(scoreOf(scope, "m") ?? "لا يوجد")} t="معدل المراجعة" />
                        <Num v={fmt(heard)} t="مرات التسميع" />
                        <Num v={fmt(scope.filter((r) => !r.heard).length)} t="لم يسمّعوا" color="var(--red)" />
                      </>
                    ) : (
                      <>
                    <Num v={fmt(scope.length)} t="عدد الطلاب" />
                    <Num v={fmt(Math.round(sum("points") / scope.length))} t="متوسط النقاط" />
                    <Num v={fmt(sum("absent"))} t="مرات الغياب" color="var(--red)" />
                    <Num v={fmt(sum("late"))} t="مرات التأخر" color="var(--amb)" />
                      </>
                    )}
                  </dl>
                </div>
              </div>
              <Section title={tasmee ? "كيف كان تسميعهم؟" : "كم حضر كل طالب؟"}>
                <div className="list">
                  {bands.map((b) => {
                    const n = scope.filter((r) => inBand(r, b.key, tasmee)).length;
                    const on = band === b.key;
                    return (
                      <button key={b.key} type="button" className="li" aria-pressed={on} disabled={!n && !on} onClick={() => setBand(on ? "" : b.key)} style={on ? { background: "var(--l)" } : undefined}>
                        <span className="h-3.5 w-3.5 shrink-0 rounded-full" style={{ background: b.color }} />
                        <span className="w-[104px] shrink-0">{b.label}</span>
                        <span className="pbar flex-1" style={{ background: "var(--bg)" }}>
                          <i style={{ width: `${(n / scope.length) * 100}%`, background: b.color }} />
                        </span>
                        <b className="w-[84px] shrink-0 text-end text-[14px]">{nStudents(n)}</b>
                      </button>
                    );
                  })}
                </div>
              </Section>
            </div>

            {!circle && circles.length > 1 && (
              <Section title={tasmee ? "تسميع الحلقات" : "حضور الحلقات"}>
                <div className="list grid-cols-2 lg:grid">
                  {shownCircles.map((x) => (
                    <button key={x.name} type="button" className="li" disabled={!x.id} onClick={() => pickCircle(x.id!)}>
                      <ShamsaSmall i={x.ref.i} w={42} />
                      <span className="x">
                        <span className="flex items-baseline justify-between gap-2">
                          <b>{x.ref.short}</b>
                          <b style={{ color: x.ref.color }}>{tasmee ? (x.score ?? "لم يُسجّل") : pct(x.rate)}</b>
                        </span>
                        <span className="pbar my-1" style={{ background: x.ref.tint }}>
                          <i style={{ width: `${(tasmee ? x.score : x.rate) ?? 0}%`, background: x.ref.color }} />
                        </span>
                        <small>{tasmee ? `سمّع ${x.rows.filter((r) => r.heard).length} من ${nStudents(x.rows.length)}` : `${nStudents(x.rows.length)}، متوسط النقاط ${fmt(x.avg)}`}</small>
                      </span>
                      <Go />
                    </button>
                  ))}
                </div>
              </Section>
            )}

            <Section
              title={band ? `${tasmee ? "تسميعهم" : "حضورهم"}: ${bands.find((b) => b.key === band)!.label}` : "الطلاب"}
              link={
                band ? (
                  <button type="button" className="lnk" onClick={() => setBand("")}>
                    اعرض الكل
                  </button>
                ) : (
                  <span>{nStudents(shown.length)}</span>
                )
              }
            >
              <div className="grid grid-cols-[minmax(0,1fr)] gap-3">
                <label className="srch">
                  <Icon name="بحث" size={22} />
                  <input value={find} onChange={(e) => setFind(e.target.value)} placeholder="ابحث بالاسم أو الرقم" aria-label="ابحث بالاسم أو الرقم" />
                </label>
                <Chips label="الترتيب" items={(tasmee ? TASMEE_SORTS : SORTS).filter(([k]) => !circle || k !== "circle")} value={circle && sort === "circle" ? "name" : sort} onChange={pickSort} />
                {shown.length ? (
                  <div className="list">
                    <div className="hidden items-center gap-3 px-3.5 py-2.5 text-[14px] font-bold lg:flex" style={{ background: "var(--l)" }} aria-hidden>
                      <span className="w-7" />
                      <span className="w-9" />
                      <span className="flex-1">الاسم</span>
                      {(tasmee ? ["سمّع", "الحفظ", "المراجعة"] : ["حاضر", "متأخر", "بعذر", "غائب"]).map((t) => (
                        <span key={t} className="w-16 text-center">
                          {t}
                        </span>
                      ))}
                      <span className="w-[170px]">{tasmee ? "معدل التسميع" : "نسبة الحضور"}</span>
                      <span className="w-20 text-end">النقاط</span>
                      <span className="w-6" />
                    </div>
                    {shown.map((r, k) => (
                      <StudentRow key={r.id} r={r} n={k + 1} tasmee={tasmee} />
                    ))}
                  </div>
                ) : (
                  <p className="wcard text-center">لا أحد بهذا الاسم.</p>
                )}
                {!whole && <p className="note">النقاط رصيد الطالب في الموسم كله، وما عداها للفترة التي اخترتها.</p>}
              </div>
            </Section>
          </div>
        )}
        {boards.length > 0 && (
          <div className="footb lg:hidden!" style={{ marginTop: 6 }}>
            <BoardActions boards={boards} name={file} className="flex-1" />
          </div>
        )}
      </div>
      <div className="sheet-print hidden print:block" aria-hidden>
        {boards.map((b, k) => (
          <div key={k} dangerouslySetInnerHTML={{ __html: b.html }} />
        ))}
      </div>
    </main>
  );
}

function ChipName({ i, on, name }: { i: number; on: boolean; name: string }) {
  return (
    <>
      <ShamsaSmall i={i} w={22} tone={on && i >= 0 ? "w" : "c"} />
      {name}
    </>
  );
}

function Num({ v, t, color }: { v: string; t: string; color?: string }) {
  return (
    <div className="flex flex-col-reverse rounded-2xl px-3.5 py-2 leading-snug" style={{ background: "var(--bg)" }}>
      <dt className="text-[13px]">{t}</dt>
      <dd className="text-[22px] font-bold" style={{ color: color ?? "var(--c)" }}>
        {v}
      </dd>
    </div>
  );
}

function StudentRow({ r, n, tasmee }: { r: SeasonRow; n: number; tasmee: boolean }) {
  const s = circleStyle(r.circle);
  const [h, m] = [scoreOf([r], "h"), scoreOf([r], "m")];
  const value = tasmee ? scoreOf([r]) : r.rate;
  const unit = tasmee ? "" : "%";
  const told = tasmee
    ? r.heard
      ? [`سمّع ${count(r.heard, "مرة واحدة", "مرتين", "مرات", "مرة")}`, h !== null && `الحفظ ${h}`, m !== null && `المراجعة ${m}`].filter(Boolean).join("، ")
      : "لم يسمّع"
    : r.rate === null
      ? "لم يُسجّل حضوره"
      : [r.absent && `غاب ${r.absent}`, r.late && `تأخر ${r.late}`, r.excused && `بعذر ${r.excused}`].filter(Boolean).join("، ") || "لم يغب ولم يتأخر";
  const cells: [number | null, string][] = tasmee
    ? [[r.heard, "var(--grn)"], [h, "var(--deep)"], [m, "var(--deep)"]]
    : [[r.present, "var(--grn)"], [r.late, "var(--amb)"], [r.excused, "var(--blu)"], [r.absent, "var(--red)"]];
  return (
    <Link href={`/admin/students/${r.id}`} prefetch={false} className="li">
      <b className="w-7 shrink-0 text-center text-[14px]">{n}</b>
      <ShamsaSmall i={s.i} w={36} />
      <span className="x">
        <b>{r.name}</b>
        <small>
          <span className="lg:hidden">{told}</span>
          <span className="hidden lg:inline">{`${s.short}، رقمه ${r.code}`}</span>
          {r.flags.length > 0 && <span style={{ color: "var(--red)" }}>{`، ${r.flags.join("، ")}`}</span>}
        </small>
      </span>
      {cells.map(([v, color], k) => (
        <b key={k} className="hidden w-16 text-center lg:block" style={v ? { color } : { color: "var(--soft)", fontWeight: 400 }}>
          {v}
        </b>
      ))}
      <span className="hidden w-[170px] items-center gap-2.5 lg:flex">
        <span className="pbar flex-1" style={{ background: s.tint }}>
          <i style={{ width: `${value ?? 0}%`, background: s.color }} />
        </span>
        <b className="w-12 text-[14px]">{value === null ? "" : `${value}${unit}`}</b>
      </span>
      <b className="hidden w-20 text-end lg:block">{fmt(r.points)}</b>
      <span className="text-end leading-snug lg:hidden">
        {value !== null && (
          <b className="block text-[17px]" style={{ color: s.color }}>
            {value}
            {unit}
          </b>
        )}
        <small>{fmt(r.points)} نقطة</small>
      </span>
      <Go />
    </Link>
  );
}
