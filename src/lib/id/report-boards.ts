import { asset, shamsa, shamsaSmall, tile } from "./circles";
import { esc, img, page, type Board, type CircleRef } from "./boards";
import { ICONS, type IconName } from "./icons";
import { LEVELS, levelOf } from "./levels";
import { fmt, nStudents } from "./words";
import { nPages } from "@/lib/plan";
import { RATE_COLORS, RATES } from "@/lib/tasmee";

/** تقارير الهوية: صفحة A4 للطالب وللحلقة، وصفحة عرضية للمجمع. كل نص يأتي من القاعدة يُهرَّب هنا. */
const D = "#12392B";
const GRN = "#307036";
const RED = "#A8321E";
export type DayMark = "present" | "late" | "excused" | "absent" | null;

export const icon = (n: IconName, c: string, s = 19, w = 4) => {
  const d = ICONS[n];
  return `<svg viewBox="0 0 48 48" width="${s}" height="${s}" fill="none" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="flex:none"><path d="${d[0]}" stroke="${c}"/>${d[1] ? `<path d="${d[1]}" fill="${c}"/>` : ""}${d[2] ? `<path d="${d[2]}" stroke="${c}"/>` : ""}</svg>`;
};
/** نصف اللون مع الأبيض، للقيم الأقل */
const soft = (hex: string) => `#${[1, 3, 5].map((i) => Math.round((parseInt(hex.slice(i, i + 2), 16) + 255) / 2).toString(16).padStart(2, "0")).join("")}`;
export const foot = (note: string, lr = 48) => `<div style="position:absolute;right:${lr}px;left:${lr}px;bottom:16px;display:flex;justify-content:space-between;font-size:12px"><span>مجمع الطرباق القرآني</span><span>${esc(note)}</span></div>`;
export const head = (c: CircleRef, small: string, title: string, under: string) =>
  `<div style="position:relative;height:142px;background:${c.color};color:#fff;overflow:hidden"><div aria-hidden="true" style="position:absolute;inset:0;opacity:.14;background:url(${tile(c.i)}) 0 0/86px"></div><div style="position:absolute;right:48px;top:0;height:142px;display:flex;gap:22px;align-items:center">${img(shamsa(c.i, "w"), 82)}<div style="line-height:1.4"><span style="font-size:15px">${esc(small)}</span><b style="display:block;font-size:${title.length > 26 ? 27 : 34}px;line-height:1.35">${esc(title)}</b><span style="font-size:16px">${esc(under)}</span></div></div>${img("horizontal-white", 190, "position:absolute;left:48px;top:53px", 37)}</div>`;
const h2 = (t: string, s = 20) => `<b style="display:block;font-size:${s}px;line-height:1.4">${esc(t)}</b>`;

/** وردة الثلاثين: الأجزاء المحفوظة، أو نسبة الحضور لمن لم يُسجَّل حفظه */
function wheel(c: CircleRef, o: { n: number; top: string; under: string; numbers: boolean }) {
  return `<div style="position:relative;width:296px;height:296px;margin:0 auto"><svg viewBox="-8 -8 416 416" width="296" height="296" aria-hidden="true">${Array.from(
    { length: 30 },
    (_, i) =>
      `<g transform="rotate(${i * 12} 200 200)"><path d="M200 26C214 46 217 74 211 104L200 118L189 104C183 74 186 46 200 26Z" fill="${i < o.n ? c.color : i === o.n && o.numbers ? "#DDB465" : c.tint}"/>${o.numbers ? `<text x="200" y="14" text-anchor="middle" transform="rotate(${-i * 12} 200 10)" font-size="12.5" font-weight="${i <= o.n ? 700 : 400}" fill="${D}">${30 - i}</text>` : ""}</g>`
  ).join("")}</svg><div style="position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;line-height:1.2"><b style="font-size:44px;color:${c.color}">${esc(o.top)}</b><span style="font-size:13px">${esc(o.under)}</span></div></div>`;
}
/** [النص، الارتفاع من 1، التسمية] */
export type Bar = [string, number, string];
const bars = (c: CircleRef, L: Bar[]) =>
  `<div style="display:flex;gap:10px;margin-top:14px">${L.map(
    ([v, h, l]) =>
      `<div style="flex:1;min-width:0;display:flex;flex-direction:column;justify-content:flex-end;align-items:center;height:118px;white-space:nowrap"><b style="font-size:${v.length > 6 ? 13 : 16}px;line-height:1.5">${esc(v)}</b><div style="width:100%;height:${Math.max(4, h * 66)}px;border-radius:8px 8px 0 0;background:${h >= 0.75 ? c.color : soft(c.color)}"></div><span style="font-size:12px;line-height:2">${esc(l)}</span></div>`
  ).join("")}</div>`;
/** [النص، التسمية، القيمة] */
export type Point = [string, string, number];
function line(c: CircleRef, P: Point[], lo: number, hi: number) {
  if (!P.length) return `<p style="margin:34px 0 0;font-size:16px;color:#48604F">تظهر هنا بعد أن يقيّمه المعلم.</p>`;
  const X = (i: number) => (P.length < 2 ? 173 : Math.round(312 - (i * 278) / (P.length - 1)));
  const Y = (v: number) => Math.round(110 - ((v - lo) / (hi - lo || 1)) * 66);
  return `<div style="margin-top:6px"><svg viewBox="0 0 346 160" width="346" height="160" aria-hidden="true"><path d="M${P.map((p, i) => `${X(i)} ${Y(p[2])}`).join(" L")}" fill="none" stroke="${c.color}" stroke-width="4" stroke-linejoin="round" stroke-linecap="round"/>${P.map(
    (p, i) =>
      `<circle cx="${X(i)}" cy="${Y(p[2])}" r="7" fill="#fff" stroke="${c.color}" stroke-width="4"/><text x="${X(i)}" y="${Y(p[2]) - 14}" text-anchor="middle" font-size="${P.length > 4 ? 13 : 15}" font-weight="700" fill="${D}">${esc(p[0])}</text><text x="${X(i)}" y="156" text-anchor="middle" font-size="12" fill="${D}">${esc(p[1])}</text>`
  ).join("")}</svg></div>`;
}
const MARK = {
  present: ["#E1EFDD", icon("حاضر", GRN)],
  late: ["#F6E7C4", icon("متأخر", "#8A5A0A")],
  excused: ["#D3E1F0", icon("مستأذن", "#233A76")],
  absent: ["#F8E3DD", icon("غائب", RED)],
} as const;
const calendar = (title: string, days: DayMark[], note: string) =>
  `<div>${h2(title)}<div style="display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:6px;margin-top:10px;text-align:center;font-size:12px">${["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس"].map((x) => `<span>${x}</span>`).join("")}${days
    .slice(0, 25)
    .map((k) => `<span style="height:${days.length > 20 ? 24 : 30}px;border-radius:9px;background:${k ? MARK[k][0] : "#F1F5EE"};display:flex;align-items:center;justify-content:center">${k ? MARK[k][1] : ""}</span>`)
    .join("")}</div><span style="display:block;margin-top:8px;font-size:13px">${esc(note)}</span></div>`;

/** ما سمّعه في الفترة: من أين إلى أين، وكم وجهًا، وتقديراته، ثم ما بقي عليه من تعويض */
export interface Recite {
  title: string;
  parts: { name: string; range: string; pages: number; rate: number | null }[];
  /** عناوين الأيام أو الأسابيع، ولكل جزء تقديره فيها */
  cols: string[];
  rates: (number | null)[][];
  owed: { h: number; m: number };
}
const RATE_BG = ["#DCEBD9", "#D5E7F3", "#D3E8E7", "#F6E7C4", "#F3DCCB", "#F8DAD3"];
const partCard = (c: CircleRef, p: Recite["parts"][number]) =>
  `<div style="background:${c.tint};border-radius:20px;padding:14px 20px;margin-top:12px;min-height:104px;box-sizing:border-box"><div style="display:flex;align-items:center;gap:10px"><b style="font-size:18px;color:${c.color}">${p.name}</b>${p.rate === null ? "" : `<span style="border-radius:99px;padding:1px 12px;font-size:13px;font-weight:700;background:#fff;color:${RATE_COLORS[p.rate]}">${RATES[p.rate]}</span>`}<b style="margin-right:auto;font-size:18px">${p.pages ? nPages(p.pages) : ""}</b></div><b style="display:block;font-size:${p.range.length > 32 ? 16 : 19}px;line-height:1.5;margin-top:8px">${esc(p.range)}</b></div>`;
const rateTable = (o: Recite) =>
  `<div>${h2("تقديراته")}<div style="display:grid;grid-template-columns:56px repeat(${o.cols.length},minmax(0,1fr));gap:7px 5px;margin-top:10px;text-align:center;font-size:12px;align-items:center"><span></span>${o.cols.map((x) => `<span>${esc(x)}</span>`).join("")}${o.parts
    .map((p, i) => `<b style="text-align:right;font-size:13px">${p.name}</b>${o.rates[i].map((r) => `<span style="height:44px;border-radius:11px;display:flex;align-items:center;justify-content:center;font-weight:700;line-height:1.25;font-size:12px;${r === null ? "background:#F1F5EE" : `background:${RATE_BG[r]};color:${RATE_COLORS[r]}`}">${r === null ? "" : RATES[r]}</span>`).join("")}`)
    .join("")}</div></div>`;
/** أوراق صغيرة بعدد أوجه التعويض، وآخرها نصف إن كان الباقي نصفًا */
const leaves = (n: number, all: number) =>
  all > 8 ? "" : `<span style="display:flex;gap:4px">${Array.from({ length: Math.ceil(n) }, (_, i) => `<span style="width:${n - i < 1 ? 9 : 18}px;height:25px;border-radius:3px 5px 5px 3px;background:#DDB465"></span>`).join("")}</span>`;
const owedStrip = ({ h, m }: Recite["owed"], tight: boolean) => {
  const box = `display:flex;align-items:center;border-radius:18px;padding:0 24px;white-space:nowrap;height:${tight ? 50 : 58}px;margin-top:${tight ? 12 : 18}px`;
  return h + m
    ? `<div style="${box};gap:16px;background:#FBF1DA"><b style="font-size:18px">عليه تعويض</b>${([["حفظ", h], ["مراجعة", m]] as const).filter(([, n]) => n).map(([t, n]) => `<span style="display:flex;align-items:center;gap:9px;font-size:16px">${leaves(n, h + m)}<span><b>${nPages(n)}</b> ${t}</span></span>`).join("")}<span style="margin-right:auto;font-size:14px;color:#6B4A0C">يسمّعها مع درسه القادم</span></div>`
    : `<div style="${box};gap:12px;background:#E1EFDD">${icon("صح", GRN, 26)}<b style="font-size:17px">لا تعويض عليه، بارك الله فيه</b></div>`;
};

export interface StudentReport {
  /** يحل محل الأعمدة والخط متى عُرف ما سمّعه */
  recite?: Recite;
  kind: string;
  name: string;
  circle: CircleRef;
  teacher: string | null;
  juz: number | null;
  attendancePct: number;
  pctLabel?: string;
  title: string;
  text: string;
  bar: number;
  barsTitle: string;
  bars: Bar[];
  calTitle: string;
  days: DayMark[];
  calNote: string;
  lineTitle: string;
  line: Point[];
  lo: number;
  hi: number;
  points: number;
  gained: number;
  gainedLabel: string;
  summary: string;
  note: string;
}
export function studentReport(o: StudentReport): Board {
  const c = o.circle;
  // شهر كامل: خمسة أسابيع في التقويم، فنشدّ المسافات لتسعه الصفحة
  const tight = !!o.recite && o.days.length > 15;
  const lv = levelOf(o.points);
  return page(
    794,
    1123,
    "background:#fff",
    `${head(c, o.kind, o.name, `حلقة ${c.name}`)}<div style="padding:20px 48px 0;font-size:14px;line-height:1.6"><div style="display:grid;grid-template-columns:318px minmax(0,1fr);gap:34px;align-items:center">${
      o.juz === null
        ? wheel(c, { n: Math.round(o.attendancePct * 0.3), top: `${o.attendancePct}%`, under: o.pctLabel ?? "حضوره هذا الموسم", numbers: false })
        : wheel(c, { n: o.juz, top: String(o.juz), under: "من 30 جزءًا", numbers: true })
    }${o.recite ? `<div>${h2(o.recite.title, o.recite.title.length > 26 ? 21 : 26)}${o.recite.parts.map((p) => partCard(c, p)).join("")}</div>` : `<div>${h2(o.title, 27)}<p style="margin:4px 0 0;font-size:16px">${esc(o.text)}</p><div style="height:14px;border-radius:99px;background:${c.tint};margin-top:12px;overflow:hidden"><div style="width:${Math.min(100, o.bar)}%;height:14px;background:${c.color};border-radius:99px"></div></div><span style="display:block;font-size:13px;margin:10px 0 -10px">${esc(o.barsTitle)}</span>${bars(c, o.bars)}</div>`}</div>
<div style="display:grid;grid-template-columns:318px minmax(0,1fr);gap:34px;margin-top:${tight ? 12 : 22}px;padding-top:${tight ? 14 : 18}px;border-top:1.5px solid #D5DFD6;min-height:${o.recite ? 150 : 236}px">${calendar(o.calTitle, o.days, o.calNote)}${o.recite ? rateTable(o.recite) : `<div>${h2(o.lineTitle)}${line(c, o.line, o.lo, o.hi)}</div>`}</div>${o.recite ? owedStrip(o.recite.owed, tight) : ""}
<div style="display:flex;align-items:center;gap:18px;margin-top:${tight ? 12 : 20}px;background:${D};color:#F6EFE2;border-radius:18px;padding:12px 24px;height:66px;box-sizing:border-box">${img("COIN", 42)}<b style="font-size:24px">${fmt(o.points)} نقطة</b><span style="font-size:15px">${o.gained > 0 ? `جمع ${fmt(o.gained)} منها ${esc(o.gainedLabel)}` : ""}</span><span style="margin-right:auto;display:flex;align-items:center;gap:12px;font-size:15px">${lv.level < LEVELS.length ? `باقي ${fmt(lv.left)} للمستوى ${lv.level + 1}` : "أعلى مستوى"}${img(`L${lv.level}`, 48)}</span></div>
<div style="display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:34px;margin-top:${tight ? 14 : 20}px"><div style="background:${c.tint};border-radius:18px;padding:16px 20px;height:${tight ? 134 : 160}px;box-sizing:border-box">${h2("الخلاصة", 18)}<p style="margin:6px 0 0;font-size:16px;line-height:1.75">${esc(o.summary)}</p></div><div>${h2("كيف تعينه في البيت؟", 18)}<div style="display:grid;gap:9px;margin-top:10px;font-size:15px">${([["تسميع", "اسمع ورده خمس دقائق قبل النوم."], ["مراجعة", "راجع معه وجهًا قديمًا كل يوم."], ["حاضر", "أوصله قبل بداية الحلقة، فأولها أبرك."]] as const).map(([i, t]) => `<div style="display:flex;gap:9px;align-items:center">${icon(i, D, 21, 3.4)}${t}</div>`).join("")}</div></div></div>
<div style="display:flex;gap:40px;margin-top:${tight ? 18 : 44}px;text-align:center">${[o.teacher ? `معلم الحلقة: ${o.teacher}` : "معلم الحلقة", "مدير المجمع", "ولي الأمر"].map((x) => `<div style="flex:1;border-top:1.5px solid ${D};padding-top:5px">${esc(x)}</div>`).join("")}</div></div>${foot(o.note)}`
  );
}

export interface CircleRow {
  name: string;
  /** أعمدة صغيرة، كل قيمة من 1 */
  spark: number[];
  bar: number;
  value: string;
  days: DayMark[];
  last: string;
  state: "g" | "o" | "r";
}
export interface CircleReport {
  kind: string;
  circle: CircleRef;
  teacher: string | null;
  title: string;
  text: string;
  numbers: [string, string][];
  cols: [string, string, string, string, string];
  rows: CircleRow[];
  good: string;
  badTitle: string;
  bad: string;
  note: string;
}
const PILL = { g: ["#DDB465", D, "للتكريم"], o: ["#E1EFDD", "#26592B", "منتظم"], r: ["#F8E3DD", RED, "للتواصل"] } as const;
export function circleReport(o: CircleReport): Board {
  const c = o.circle;
  const G = "26px 128px 92px minmax(0,1fr) 128px 54px 100px";
  const hh = Math.min(49, Math.floor(500 / Math.max(1, o.rows.length)));
  const small = hh < 30;
  const cell = small ? 7 : 9;
  return page(
    794,
    1123,
    "background:#fff",
    `${head(c, o.kind, `حلقة ${c.name}`, o.teacher ? `المعلم: ${o.teacher}` : "")}<div style="padding:22px 48px 0;font-size:14px;line-height:1.6"><div style="display:flex;align-items:flex-end;justify-content:space-between;gap:24px"><div>${h2(o.title, 28)}<p style="margin:2px 0 0;font-size:16px">${esc(o.text)}</p></div><div style="display:flex;gap:30px;text-align:center;line-height:1.3;white-space:nowrap">${o.numbers.map(([n, t]) => `<div><b style="font-size:32px;color:${c.color}">${esc(n)}</b><br>${esc(t)}</div>`).join("")}</div></div>
<div style="display:grid;grid-template-columns:${G};font-weight:700;border-bottom:2.5px solid ${D};margin-top:18px;padding-bottom:6px;font-size:13px"><span></span>${[...o.cols, "الحالة"].map((x) => `<span>${esc(x)}</span>`).join("")}</div>${o.rows
      .map((r, i) => {
        const p = PILL[r.state];
        return `<div style="display:grid;grid-template-columns:${G};align-items:center;height:${hh}px;border-bottom:1px solid #D5DFD6;font-size:${small ? 12.5 : 14}px;line-height:1.3"><b>${i + 1}</b><b style="white-space:nowrap;overflow:hidden">${esc(r.name)}</b><div style="display:flex;gap:4px;align-items:flex-end;height:${Math.round(hh * 0.68)}px">${r.spark.map((v) => `<span style="width:13px;height:${Math.round(3 + v * hh * 0.58)}px;border-radius:4px 4px 0 0;background:${v >= 0.6 ? c.color : soft(c.color)}"></span>`).join("")}</div><div style="display:flex;align-items:center;gap:8px"><div style="width:${r.bar * 62}%;height:${small ? 9 : 14}px;border-radius:99px;background:${c.color}"></div><b style="font-size:${small ? 13 : 16}px">${esc(r.value)}</b></div><div style="display:grid;grid-template-columns:repeat(${r.days.length > 20 ? 13 : 10},${cell}px);gap:${small ? 2 : 3}px">${r.days.map((k) => `<span style="width:${cell}px;height:${cell}px;border-radius:3px;background:${k === "present" || k === "late" ? GRN : k === "excused" ? "#8FA9CF" : k === "absent" ? "#E39A86" : "#E6ECE4"}"></span>`).join("")}</div><b>${esc(r.last)}</b><b style="justify-self:start;border-radius:99px;padding:${small ? 0 : 2}px 12px;font-size:${small ? 11.5 : 13}px;background:${p[0]};color:${p[1]}">${p[2]}</b></div>`;
      })
      .join("")}
<div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px;margin-top:20px">${(
      [
        ["#DDB465", icon("تكريم", D, 40, 3), "نكرّمهم", o.good],
        ["#F8E3DD", icon("اتصال", RED, 40, 3), o.badTitle, o.bad],
      ] as const
    )
      .map(([bg, ic, t, s]) => `<div style="background:${bg};border-radius:18px;padding:14px 20px;display:flex;gap:14px;align-items:center;min-height:76px">${ic}<div style="line-height:1.5">${h2(t, 18)}${esc(s)}</div></div>`)
      .join("")}</div>${o.rows.length < 20 ? `<div style="margin-top:20px">${h2("ملاحظات المعلم", 18)}</div><div style="border-bottom:1.5px dotted ${D};height:28px"></div><div style="border-bottom:1.5px dotted ${D};height:32px"></div>` : ""}</div>${foot(o.note)}`
  );
}

export interface AllReport {
  title: string;
  sub: string;
  numbers: [string, string][];
  question: string;
  prev: string | null;
  unit: string;
  v: { circle: CircleRef; value: number; students: number; attendance: number; tasmee?: number; diff: number | null }[];
  cards: { bg: string; circle: CircleRef; title: string; text: string }[];
}
export function allReport(o: AllReport): Board {
  const V = [...o.v].sort((a, b) => b.value - a.value);
  const mx = V[0]?.value ?? 1;
  const mn = V.at(-1)?.value ?? 0;
  const w = Math.min(134, Math.floor(1035 / Math.max(1, V.length)) - 8);
  return page(
    1123,
    794,
    "background:#fff",
    `<div style="position:relative;height:176px;background:${D};color:#F6EFE2;overflow:hidden"><div aria-hidden="true" style="position:absolute;inset:0;opacity:.1;background:url(${asset("pattern-sage")}) 0 0/110px 57.9px"></div>${img("primary-sage", 156, "position:absolute;right:40px;top:10px")}<div style="position:absolute;right:218px;top:0;height:176px;display:flex;flex-direction:column;justify-content:center"><b style="font-size:34px;line-height:1.35">${esc(o.title)}</b><span style="font-size:18px">${esc(o.sub)}</span></div><div style="position:absolute;left:44px;top:0;height:176px;display:flex;gap:38px;align-items:center;text-align:center;line-height:1.3">${o.numbers.map(([n, t]) => `<div><b style="font-size:42px;color:#DDB465">${esc(n)}</b><br><span style="font-size:15px">${esc(t)}</span></div>`).join("")}</div></div>
<div style="padding:18px 44px 0;font-size:15px;line-height:1.5"><div style="display:flex;justify-content:space-between;align-items:baseline">${h2(o.question, 23)}<span style="font-size:13px">${o.prev ? `الزيادة والنقص عن ${esc(o.prev)}` : ""}</span></div><div style="display:flex;justify-content:space-between;margin-top:-30px">${V.map((x) => {
      const h = Math.round(174 + ((x.value - mn) / (mx - mn || 1)) * 110);
      return `<div style="width:${w}px;display:flex;flex-direction:column;justify-content:flex-end;height:420px"><div style="position:relative;width:${w}px;height:${h}px"><svg viewBox="0 0 134 ${h}" width="${w}" height="${h}" preserveAspectRatio="none" aria-hidden="true" style="position:absolute;left:0;top:0"><path d="M0 ${h}V83C0 35 40 17 67 0C94 17 134 35 134 83V${h}Z" fill="${x.circle.color}"/></svg>${img(shamsa(x.circle.i, "w"), 50, `position:absolute;left:${w / 2 - 25}px;top:46px`)}<b style="position:absolute;left:0;right:0;bottom:6px;text-align:center;color:#fff;font-size:32px;line-height:1.2">${x.value}${o.unit}</b></div><div style="text-align:center;padding-top:8px;line-height:1.55;height:78px"><b style="font-size:18px">${esc(x.circle.short)}</b><br><span style="font-size:13px">${nStudents(x.students)}، ${x.tasmee === undefined ? `حضور ${x.attendance}%` : `التسميع ${x.tasmee}`}</span>${x.diff === null ? "" : `<br><b style="font-size:13px;color:${x.diff < 0 ? RED : GRN}">${x.diff === 0 ? "كما هو" : `${x.diff < 0 ? "نقص" : "زاد"} ${Math.abs(x.diff)}`}</b>`}</div></div>`;
    }).join("")}</div>
<div style="display:grid;grid-template-columns:repeat(${Math.max(1, o.cards.length)},minmax(0,1fr));gap:16px;margin-top:14px">${o.cards.map((k) => `<div style="border-radius:16px;background:${k.bg};padding:10px 16px;display:flex;gap:14px;align-items:center">${img(shamsaSmall(k.circle.i), 40)}<div style="line-height:1.45"><b style="font-size:17px">${esc(k.title)}</b><br><span style="font-size:14px">${esc(k.text)}</span></div></div>`).join("")}</div></div>`
  );
}
