import { asset, shamsa, tile, circleTitle } from "./circles";
import { archSvg, esc, img, logos, page, type Board, type CircleRef } from "./boards";
import { D, foot, GRN, h2, head, icon, MARK, RATE_BG, ratePill, RED, soft, type DayMark } from "./report-boards";
import { LEVELS, levelOf } from "./levels";
import { fmt } from "./words";
import { pagesEn, RATES_EN, STATUS_EN } from "./english";
import { nPages } from "@/lib/plan";
import { RATE_COLORS, RATES } from "@/lib/tasmee";

/** تقارير الطالب لأهله، ولكل واحد شكله: الأسبوع يومًا بيوم، والشهر صورة عامة، والاختبار نتيجة. */
const GOLD = "#DDB465";
const SAND = "#F6EFE2";
const SOFT = "#48604F";
const W = 794;
const H = 1123;
/** المجرور والمنصوب: «وجهين» */
const pagesA = (v: number) => nPages(v).replace(/^وجهان/, "وجهين");

type Owed = { h: number; m: number };
/** نص وترجمته الصغيرة، لأوراق الحلقة الصباحية */
const duo = (en: boolean | undefined, ar: string, e: string, s = 0.82) => (en ? `${ar} <span dir="ltr" style="font-weight:400;font-size:${s}em;opacity:.82">${e}</span>` : ar);
/** أوراق صغيرة بعدد أوجه التعويض، وآخرها نصف إن كان الباقي نصفًا */
const leaves = (n: number, all: number) =>
  all > 8 ? "" : `<span style="display:flex;gap:4px">${Array.from({ length: Math.ceil(n) }, (_, i) => `<span style="width:${n - i < 1 ? 9 : 18}px;height:25px;border-radius:3px 5px 5px 3px;background:${GOLD}"></span>`).join("")}</span>`;
const owedStrip = (o: Owed | null, top: number, en?: boolean, bg = "#FBF1DA") => {
  if (!o) return "";
  const { h, m } = o;
  const box = `display:flex;align-items:center;border-radius:18px;padding:0 24px;white-space:nowrap;height:56px;margin-top:${top}px`;
  return h + m
    ? `<div style="${box};gap:16px;background:${bg}"><b style="font-size:18px">${duo(en, "عليه تعويض", "To make up", 0.78)}</b>${([["حفظ", h], ["مراجعة", m]] as const).filter(([, n]) => n).map(([t, n]) => `<span style="display:flex;align-items:center;gap:9px;font-size:16px">${leaves(n, h + m)}<span${en ? ' style="line-height:1.25"' : ""}><b>${nPages(n)}</b> ${t}${en ? `<br><span dir="ltr" style="font-size:12.5px">${pagesEn(n)}, ${t === "حفظ" ? "new lesson" : "revision"}</span>` : ""}</span></span>`).join("")}${en ? "" : `<span style="margin-right:auto;font-size:14px;color:#6B4A0C">يسمّعها مع درسه القادم</span>`}</div>`
    : `<div style="${box};gap:12px;background:#E1EFDD">${icon("صح", GRN, 26)}<b style="font-size:17px">${duo(en, "لا تعويض عليه، بارك الله فيه", "Nothing to make up")}</b></div>`;
};
const pointsStrip = (points: number | null, top: number) => {
  if (points === null) return "";
  const lv = levelOf(points);
  return `<div style="display:flex;align-items:center;gap:16px;margin-top:${top}px;background:${D};color:${SAND};border-radius:18px;padding:0 24px;height:64px;box-sizing:border-box">${img("COIN", 40)}<span style="font-size:16px">رصيده <b style="font-size:23px">${fmt(points)}</b> نقطة</span><span style="margin-right:auto;display:flex;align-items:center;gap:12px;font-size:15px">${lv.level < LEVELS.length ? `باقي ${fmt(lv.left)} للمستوى ${lv.level + 1}` : "أعلى مستوى"}${img(`L${lv.level}`, 46)}</span></div>`;
};

/* ---------- الأسبوع: يومًا بيوم ---------- */
export interface Heard1 {
  rate: number;
  /** لا أوجه في السجلات القديمة التي فيها التقدير وحده */
  pages: number | null;
  /** ما كان عليه ذلك اليوم */
  plan: number | null;
  range: string;
  rangeEn?: string;
}
export interface WeekDay {
  name: string;
  date: string;
  /** اليوم والتاريخ بالإنجليزية */
  en?: string;
  mark: DayMark;
  /** لم يأت بعد */
  coming: boolean;
  h: Heard1 | null;
  m: Heard1 | null;
}
export interface WeekReport {
  name: string;
  circle: CircleRef;
  period: string;
  days: WeekDay[];
  /** القيمة، وعنوانها، وترجمته */
  numbers: [string, string, string?][];
  /** null لمن لم يوضع منهجه بعد */
  owed: Owed | null;
  /** null لمن لا نقاط في حلقته */
  points: number | null;
  /** تُكتب الورقة بالعربية والإنجليزية */
  en?: boolean;
}
const STATE = { present: "حاضر", late: "متأخر", excused: "مستأذن", absent: "غائب" } as const;
const STATE_FG = { present: GRN, late: "#7A5200", excused: "#233A76", absent: RED } as const;
const amount = (x: Heard1) => (x.pages === null || x.rate === 5 ? "" : x.plan && x.pages < x.plan ? `${nPages(x.pages)} من ${pagesA(x.plan)}` : nPages(x.pages));

export function weekReport(o: WeekReport): Board {
  const c = o.circle;
  const en = o.en;
  const hh = Math.min(en ? 136 : 118, Math.floor(((en ? 690 : 590) - (o.days.length - 1) * 10) / Math.max(1, o.days.length)));
  const cell = (t: string, x: Heard1 | null) =>
    `<div style="min-width:0;padding:0 18px;border-right:1.5px solid #E3E9E1;display:flex;flex-direction:column;justify-content:center;gap:5px"><div style="display:flex;align-items:center;gap:9px;white-space:nowrap"><span style="font-size:15px;color:${SOFT}${en ? ";line-height:1.2" : ""}">${t}${en ? `<br><span style="font-size:12px">${t === "الحفظ" ? "New lesson" : "Revision"}</span>` : ""}</span>${x ? ratePill(x.rate, 14) : ""}<b style="margin-right:auto;font-size:15px${en ? ";line-height:1.2;text-align:left" : ""}">${x ? amount(x) : ""}${en && x?.pages && x.rate !== 5 ? `<br><span dir="ltr" style="font-size:12px;font-weight:400">${pagesEn(x.pages)}</span>` : ""}</b></div><b style="font-size:${x && x.range.length > 30 ? 15 : 17.5}px;line-height:1.4;${x?.range ? "" : `font-weight:400;color:${SOFT}`}">${x ? esc(x.range) : duo(en, "لم يسمّع", "Did not recite")}</b>${en && x ? `<span dir="ltr" style="text-align:right;font-size:13.5px;line-height:1.3;color:${SOFT}">${esc([RATES_EN[x.rate], x.rangeEn].filter(Boolean).join(" · "))}</span>` : ""}</div>`;
  const row = (d: WeekDay) => {
    const away = !d.h && !d.m && (d.mark === "absent" || d.mark === "excused");
    const bg = d.mark && !d.coming ? MARK[d.mark][0] : "#F1F5EE";
    return `<div style="display:grid;grid-template-columns:138px ${away || d.coming ? "minmax(0,1fr)" : "minmax(0,1fr) minmax(0,1fr)"};height:${hh}px;border-radius:20px;overflow:hidden;box-shadow:inset 0 0 0 1.5px #DDE5DB;margin-bottom:10px;background:#fff"><div style="background:${bg};padding:0 18px;display:flex;flex-direction:column;justify-content:center;line-height:1.4"><b style="font-size:21px">${esc(d.name)}</b><span style="font-size:13.5px">${esc(d.date)}</span>${en ? `<span style="font-size:12.5px">${esc(d.en)}</span>` : ""}${d.mark && !d.coming ? `<span style="display:flex;align-items:center;gap:6px;font-size:15px;font-weight:700;margin-top:3px;color:${STATE_FG[d.mark]}">${MARK[d.mark][1]}<span style="white-space:nowrap">${duo(en, STATE[d.mark], STATUS_EN[d.mark], 0.8)}</span></span>` : ""}</div>${
      d.coming
        ? `<div style="display:flex;align-items:center;padding:0 22px;font-size:16px;color:${SOFT}"><span>${duo(en, "لم يأتِ بعد", "Coming")}</span></div>`
        : away
          ? `<div style="display:flex;align-items:center;padding:0 22px;font-size:18px;font-weight:700;color:${STATE_FG[d.mark!]}"><span>${d.mark === "absent" ? duo(en, "غاب بلا عذر، ولم يسمّع", "Absent without excuse") : duo(en, "استأذن هذا اليوم", "Excused")}</span></div>`
          : cell("الحفظ", d.h) + cell("المراجعة", d.m)
    }</div>`;
  };
  return page(
    W,
    H,
    "background:#fff",
    `${head(c, en ? "التقرير الأسبوعي  Weekly report" : "التقرير الأسبوعي", o.name, circleTitle(c.name) + (en ? "  Morning class" : ""))}<div style="padding:20px 48px 0;font-size:15px;line-height:1.5"><div style="display:flex;align-items:baseline;justify-content:space-between">${en ? `<b style="font-size:25px;line-height:1.4">${duo(en, "أسبوعه يومًا بيوم", "Day by day", 0.7)}</b>` : h2("أسبوعه يومًا بيوم", 25)}<span style="font-size:16px">${esc(o.period)}</span></div>
<div style="display:grid;grid-template-columns:repeat(${o.numbers.length},minmax(0,1fr));gap:12px;margin:12px 0 16px">${o.numbers.map(([v, t, e]) => `<div style="background:${c.tint};border-radius:18px;padding:9px 6px;text-align:center;line-height:1.35;white-space:nowrap"><b style="display:block;font-size:${v.length > 9 ? 19 : 24}px;color:${c.color}">${esc(v)}</b><span style="font-size:14px">${duo(!!e, esc(t), esc(e), 0.9)}</span></div>`).join("")}</div>${o.days.map(row).join("")}${owedStrip(o.owed, 6, en)}${pointsStrip(o.points, 12)}</div>${foot(o.period)}`
  );
}

/* ---------- الشهر: الصورة العامة ---------- */
export interface MonthReport {
  name: string;
  circle: CircleRef;
  /** «شهر رجب» */
  period: string;
  juz: number | null;
  attendancePct: number | null;
  /** خانات التقويم */
  days: DayMark[];
  daysNote: string;
  numbers: [string, string, string?][];
  parts: { name: string; range: string; rangeEn?: string; pages: number; rate: number | null }[];
  /** معدل كل أسبوع من 100، وكم وجهًا سمّع فيه */
  weeks: { name: string; en?: string; score: number | null; pages: number }[];
  /** كم مرة أخذ كل تقدير، في الحفظ والمراجعة معًا */
  rates: number[];
  /** null لمن لم يوضع منهجه بعد */
  owed: Owed | null;
  points: number | null;
  en?: boolean;
  /** «January 2027» */
  periodEn?: string;
  noteEn?: string;
}
/** وردة الثلاثين: الأجزاء المحفوظة، أو نسبة الحضور لمن لم يُسجَّل حفظه */
function wheel(c: CircleRef, o: { n: number; top: string; under: string }, s = 214) {
  return `<div style="position:relative;width:${s}px;height:${s}px;margin:0 auto"><svg viewBox="16 16 368 368" width="${s}" height="${s}" aria-hidden="true">${Array.from({ length: 30 }, (_, i) => `<path transform="rotate(${i * 12} 200 200)" d="M200 26C214 46 217 74 211 104L200 118L189 104C183 74 186 46 200 26Z" fill="${i < o.n ? c.color : c.tint}"/>`).join("")}</svg><div style="position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;line-height:1.2"><b style="font-size:35px;color:${c.color}">${esc(o.top)}</b><span style="font-size:13px">${esc(o.under)}</span></div></div>`;
}
export function monthReport(o: MonthReport): Board {
  const c = o.circle;
  const en = o.en;
  const title = (ar: string, e: string) => (en ? `<b style="font-size:20px;line-height:1.4">${duo(en, ar, e, 0.75)}</b>` : h2(ar, 20));
  const card = "background:#fff;border-radius:24px;box-sizing:border-box";
  const cal = `<div style="display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:5px;margin-top:8px;text-align:center;font-size:12.5px">${["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس"].map((x, k) => `<span>${x}${en ? ` ${["Sun", "Mon", "Tue", "Wed", "Thu"][k]}` : ""}</span>`).join("")}${o.days
    .slice(0, 30)
    .map((k) => `<span style="height:${o.days.length > 25 ? 20 : o.days.length > 20 ? 24 : 28}px;border-radius:9px;background:${k ? MARK[k][0] : "#F1F5EE"};display:flex;align-items:center;justify-content:center">${k ? MARK[k][1] : ""}</span>`)
    .join("")}</div>`;
  const ww = Math.min(116, Math.floor(640 / Math.max(1, o.weeks.length)) - 12);
  const arch = (w: MonthReport["weeks"][number]) => {
    const h = w.score === null ? 52 : Math.round(62 + ((Math.max(40, w.score) - 40) / 60) * 78);
    return `<div style="width:${ww}px;height:206px;display:flex;flex-direction:column;justify-content:flex-end;text-align:center;line-height:1.4"><div style="position:relative;height:${h}px">${archSvg(ww, h, w.score === null ? "#E6ECE4" : w.score >= 75 ? c.color : soft(c.color))}<b style="position:absolute;left:0;right:0;bottom:8px;font-size:${w.score === null ? 13 : 25}px;color:${w.score === null ? SOFT : w.score >= 75 ? "#fff" : D}">${w.score === null ? "لم يسمّع" : w.score}</b></div><b style="font-size:14px;margin-top:5px;white-space:nowrap">${duo(en, esc(w.name), esc(w.en), 0.9)}</b><span style="font-size:13px;height:19px;white-space:nowrap">${w.pages ? (en ? `${nPages(w.pages)} <span dir="ltr">(${pagesEn(w.pages)})</span>` : nPages(w.pages)) : ""}</span></div>`;
  };
  const got = o.rates.map((n, i) => [n, i] as const).filter(([n]) => n);
  return page(
    W,
    H,
    `background:${c.tint}`,
    `<div style="position:absolute;left:0;top:0;width:${W}px;height:268px;background:${c.color};border-radius:0 0 50% 50%/0 0 46px 46px;overflow:hidden"><div aria-hidden="true" style="position:absolute;inset:0;opacity:.16;background:url(${tile(c.i)}) 0 0/96px"></div><div aria-hidden="true" style="position:absolute;left:-60px;top:-70px;opacity:.14">${img(shamsa(c.i, "w"), 380)}</div></div>
<div style="position:relative;height:186px;color:#fff"><div style="position:absolute;right:48px;top:22px;width:460px;line-height:1.35"><span style="font-size:16px">${duo(en, "التقرير الشهري", "Monthly report", 0.95)}</span><b style="display:block;font-size:50px;line-height:1.3">${duo(!!o.periodEn, esc(o.period), esc(o.periodEn), 0.4)}</b><b style="display:block;font-size:${o.name.length > 30 ? 20 : 25}px">${esc(o.name)}</b><span style="font-size:15px">${duo(en, esc(circleTitle(c.name)), "Morning class", 0.95)}</span></div>${logos("white", 92, "position:absolute;left:44px;top:34px")}</div>
<div style="position:relative;padding:0 40px;font-size:15px;line-height:1.5"><div style="${card};display:grid;grid-template-columns:repeat(${o.numbers.length},minmax(0,1fr));height:92px;align-items:center;text-align:center;line-height:1.35">${o.numbers.map(([v, t, e], i) => `<div style="white-space:nowrap;${i ? "border-right:1.5px solid #E3E9E1" : ""}"><b style="display:block;font-size:${v.length > 9 ? 20 : 27}px;color:${c.color}">${esc(v)}</b><span style="font-size:14px">${duo(!!e, esc(t), esc(e), 0.9)}</span></div>`).join("")}</div>
<div style="${card};margin-top:12px;padding:14px 22px;display:grid;grid-template-columns:226px minmax(0,1fr);gap:24px;align-items:center;height:238px">${
      o.juz === null
        ? wheel(c, { n: Math.round((o.attendancePct ?? 0) * 0.3), top: o.attendancePct === null ? "0%" : `${o.attendancePct}%`, under: en ? "الحضور Attended" : "حضور الشهر" })
        : wheel(c, { n: o.juz, top: String(o.juz), under: en ? "من 30 جزءًا juz" : "من 30 جزءًا" })
    }<div><div style="display:flex;justify-content:space-between;align-items:baseline">${title("حضوره", "Attendance")}<span style="font-size:14px;line-height:1.3;text-align:left">${esc(o.daysNote)}${o.noteEn ? `<br><span dir="ltr" style="font-size:12.5px">${esc(o.noteEn)}</span>` : ""}</span></div>${cal}</div></div>
<div style="${card};margin-top:12px;padding:12px 22px 10px;height:302px"><div style="display:flex;justify-content:space-between;align-items:baseline">${title("تسميعه في كل أسبوع", "Recitation each week")}<span style="font-size:14px">${duo(en, "المعدل من 100", "Average out of 100", 0.9)}</span></div>${got.length ? "" : `<div style="height:220px;display:flex;align-items:center;justify-content:center;font-size:19px;color:${SOFT}">${duo(en, "لم يُسجَّل له تسميع هذا الشهر", "Nothing recited this month")}</div>`}<div style="display:flex;justify-content:space-around">${got.length ? o.weeks.map(arch).join("") : ""}</div><div style="display:flex;justify-content:center;gap:7px;height:32px;margin-top:6px;align-items:center;white-space:nowrap">${got.map(([n, i]) => `<span style="border-radius:99px;padding:2px 11px;font-size:${en ? 12.5 : 13.5}px;font-weight:700;background:${RATE_BG[i]};color:${RATE_COLORS[i]}">${RATES[i]}${en ? ` ${RATES_EN[i]}` : ""} ${n}</span>`).join("")}</div></div>
<div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;margin-top:12px">${o.parts.map((p) => `<div style="${card};padding:12px 20px;height:${en ? 122 : 96}px"><div style="display:flex;align-items:center;gap:9px;white-space:nowrap"><b style="font-size:18px;color:${c.color}">${duo(en, p.name, p.name === "الحفظ" ? "New lesson" : "Revision", 0.75)}</b>${p.rate === null ? "" : ratePill(p.rate, 13)}<b style="margin-right:auto;font-size:17px">${p.pages ? nPages(p.pages) : ""}</b></div><b style="display:block;font-size:${p.range.length > 32 ? 14.5 : 17}px;line-height:1.45;margin-top:7px">${esc(p.range)}</b>${en ? `<span dir="ltr" style="display:block;text-align:right;font-size:14px;color:${SOFT}">${esc([p.rangeEn, p.pages ? pagesEn(p.pages) : ""].filter(Boolean).join(" · "))}</span>` : ""}</div>`).join("")}</div>${owedStrip(o.owed, 12, en, en ? "#fff" : undefined)}${pointsStrip(o.points, 10)}</div>`
  );
}

/* ---------- الاختبار: نتيجة ---------- */
export interface ExamReport {
  name: string;
  circle: CircleRef;
  /** «رجب» */
  month: string;
  date: string;
  /** المجموع من 100 */
  total: number;
  grade: string;
  range: string;
  /** [الجانب، الدرجة، من كم] */
  parts: [string, number, number][];
  /** لكل سؤال: [خطأ جلي، خطأ يسير] */
  q: [number, number][];
  en?: boolean;
  rangeEn?: string;
}
const PARTS_EN: Record<string, string> = { "الحفظ": "Memorising", "التجويد": "Tajweed", "السلوك": "Conduct", "المواظبة": "Attendance" };
const mistakes = (j: number, y: number) => (j + y ? [j ? `${j} جلي` : "", y ? `${y} يسير` : ""].filter(Boolean).join("، ") : "بلا أخطاء");
export function examReport(o: ExamReport): Board {
  const c = o.circle;
  const en = o.en;
  const tone = o.total >= 75 ? GRN : o.total >= 60 ? "#A8741A" : RED;
  const R = 106;
  const L = 2 * Math.PI * R;
  const top = 176;
  const J = o.q.reduce((n, x) => n + x[0], 0);
  const Y = o.q.reduce((n, x) => n + x[1], 0);
  return page(
    W,
    H,
    `background:${D};color:${D}`,
    `<div aria-hidden="true" style="position:absolute;inset:0;opacity:.09;background:url(${asset("pattern-sage")}) 0 0/130px 68.4px"></div>
<div style="position:absolute;right:48px;top:34px;color:${SAND};line-height:1.35"><b style="display:block;font-size:35px;color:${GOLD}">${duo(en, "نتيجة الاختبار", "Test result", 0.55)}</b><b style="font-size:21px">${esc(o.month)}</b><br><span style="font-size:15px">${esc(o.date)}</span></div>${logos("sage", 94, "position:absolute;left:44px;top:34px")}
<div style="position:absolute;left:34px;top:${top}px">${archSvg(W - 68, H - top, SAND)}</div>
<div style="position:absolute;left:34px;right:34px;top:${top + 74}px;padding:0 40px;font-size:15px;line-height:1.5"><div style="position:relative;width:264px;height:264px;margin:0 auto"><svg viewBox="0 0 264 264" width="264" height="264" aria-hidden="true"><circle cx="132" cy="132" r="${R}" fill="#fff" stroke="#E6DCC6" stroke-width="22"/><circle cx="132" cy="132" r="${R}" fill="none" stroke="${tone}" stroke-width="22" stroke-linecap="round" stroke-dasharray="${(L * Math.min(100, o.total)) / 100} ${L}" transform="rotate(-90 132 132)"/></svg><div style="position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;line-height:1.15"><b dir="ltr" style="font-size:${String(o.total).length > 3 ? 50 : 64}px;color:${tone}">${o.total}%</b><b style="font-size:22px">${esc(o.grade)}</b></div></div>
<div style="text-align:center;line-height:1.4;margin-top:8px"><b style="display:block;font-size:${o.name.length > 34 ? 25 : 31}px">${esc(o.name)}</b><span style="display:inline-flex;align-items:center;gap:8px;font-size:17px;color:${c.color};font-weight:700">${img(shamsa(c.i), 30)}${esc(circleTitle(c.name))}</span></div>
<div style="background:#fff;border-radius:20px;margin-top:18px;padding:14px 24px;display:flex;justify-content:space-between;align-items:center;gap:16px"><span style="font-size:16px;flex:none">${duo(en, "اختُبر في", "Tested in", 0.9)}</span><b style="font-size:19px${en ? ";line-height:1.3" : ""}">${esc(o.range)}${en && o.rangeEn ? `<br><span dir="ltr" style="display:block;text-align:right;font-size:14px;font-weight:400">${esc(o.rangeEn)}</span>` : ""}</b></div>
<div style="display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px;margin-top:14px">${o.parts.map(([t, v, x]) => `<div style="background:#fff;border-radius:20px;padding:15px 16px 18px;line-height:1.4"><span style="font-size:15px;white-space:nowrap">${duo(en, t, PARTS_EN[t] ?? "", 0.8)}</span><div style="white-space:nowrap"><b style="font-size:28px">${v}</b> <span style="font-size:14px;color:${SOFT}">من ${x}</span></div><div style="height:9px;border-radius:99px;background:#EDE5D3;overflow:hidden;margin-top:5px"><div style="width:${Math.min(100, (v / x) * 100)}%;height:9px;border-radius:99px;background:${v / x >= 0.75 ? GRN : v / x >= 0.6 ? GOLD : "#C9654F"}"></div></div></div>`).join("")}</div>
<div style="display:flex;justify-content:space-between;align-items:baseline;margin-top:24px">${en ? `<b style="font-size:21px">${duo(en, "أسئلة الحفظ", "Questions", 0.75)}</b>` : h2("ما حصل في أسئلة الحفظ", 21)}<span style="font-size:15px">${J + Y ? `الأخطاء: ${mistakes(J, Y)}` : "لم يخطئ في سؤال، ما شاء الله"}</span></div>
<div style="display:grid;grid-template-columns:repeat(${Math.max(1, o.q.length)},minmax(0,1fr));gap:10px;margin-top:9px">${o.q
      .map(([j, y], i) => {
        const v = Math.max(0, 10 - j - y * 0.5);
        const ok = !(j + y);
        return `<div style="background:${ok ? "#E1EFDD" : v >= 7 ? "#fff" : "#F8E3DD"};border-radius:20px;padding:17px 6px 19px;text-align:center;line-height:1.4"><span style="font-size:14px">${en ? `سؤال Q${i + 1}` : `السؤال ${i + 1}`}</span><b style="display:block;font-size:36px;line-height:1.35;color:${ok ? GRN : v >= 7 ? D : RED}">${v}</b><span style="display:block;font-size:13px;color:${SOFT}">من 10</span><b style="display:block;font-size:14px;margin-top:6px;color:${ok ? GRN : D}">${mistakes(j, y)}</b></div>`;
      })
      .join("")}</div></div>
<div style="position:absolute;left:34px;right:34px;bottom:20px;text-align:center;font-size:13.5px;color:${SOFT}">${duo(en, "الخطأ الجلي ينقص درجة، واليسير نصف درجة", "Clear mistake −1, minor −½", 0.95)}</div>`
  );
}
