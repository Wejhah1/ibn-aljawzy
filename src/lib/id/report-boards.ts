import { asset, shamsa, shamsaSmall, tile, circleTitle } from "./circles";
import { esc, img, logos, page, support, type Board, type CircleRef } from "./boards";
import { ICONS, type IconName } from "./icons";
import { nStudents } from "./words";
import { RATE_COLORS, RATES } from "@/lib/tasmee";

/** تقارير الهوية: صفحة A4 للطالب وللحلقة، وصفحة عرضية للمجمع. كل نص يأتي من القاعدة يُهرَّب هنا. */
export const D = "#12392B";
export const GRN = "#307036";
export const RED = "#A8321E";
export type DayMark = "present" | "late" | "excused" | "absent" | null;

export const icon = (n: IconName, c: string, s = 19, w = 4) => {
  const d = ICONS[n];
  return `<svg viewBox="0 0 48 48" width="${s}" height="${s}" fill="none" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="flex:none"><path d="${d[0]}" stroke="${c}"/>${d[1] ? `<path d="${d[1]}" fill="${c}"/>` : ""}${d[2] ? `<path d="${d[2]}" stroke="${c}"/>` : ""}</svg>`;
};
/** نصف اللون مع الأبيض، للقيم الأقل */
export const soft = (hex: string) => `#${[1, 3, 5].map((i) => Math.round((parseInt(hex.slice(i, i + 2), 16) + 255) / 2).toString(16).padStart(2, "0")).join("")}`;
export const foot = (note: string, lr = 48) => `<div style="position:absolute;right:${lr}px;left:${lr}px;bottom:16px;display:flex;justify-content:space-between;font-size:12px"><span>مجمع الطرباق القرآني</span><span>${esc(note)}</span></div>`;
/** ذيل ما يُطبع للإدارة والمعلمين، وفي زاويته باركود الدعم. لا يُستعمل في تقارير أولياء الأمور */
export const footSupport = (note: string, lr = 48) => `<div style="position:absolute;right:${lr}px;left:${lr + 112}px;bottom:16px;display:flex;justify-content:space-between;font-size:12px"><span>مجمع الطرباق القرآني</span><span>${esc(note)}</span></div>${support(96, `left:${lr}px;bottom:14px`)}`;
/** ما يأخذه الباركود من أسفل الورقة */
export const SUP = 140;
export const head = (c: CircleRef, small: string, title: string, under: string) =>
  `<div style="position:relative;height:142px;background:${c.color};color:#fff;overflow:hidden"><div aria-hidden="true" style="position:absolute;inset:0;opacity:.14;background:url(${tile(c.i)}) 0 0/86px"></div><div style="position:absolute;right:48px;top:0;height:142px;display:flex;gap:22px;align-items:center">${img(shamsa(c.i, "w"), 82)}<div style="line-height:1.4;max-width:384px"><span style="font-size:15px">${esc(small)}</span><b style="display:block;font-size:${title.length > 30 ? 22 : title.length > 21 ? 26 : 33}px;line-height:1.35">${esc(title)}</b><span style="font-size:16px">${esc(under)}</span></div></div>${logos("white", 88, "position:absolute;left:44px;top:27px")}</div>`;
export const h2 = (t: string, s = 20) => `<b style="display:block;font-size:${s}px;line-height:1.4">${esc(t)}</b>`;

export const MARK = {
  present: ["#E1EFDD", icon("حاضر", GRN)],
  late: ["#F6E7C4", icon("متأخر", "#8A5A0A")],
  excused: ["#D3E1F0", icon("مستأذن", "#233A76")],
  absent: ["#F8E3DD", icon("غائب", RED)],
} as const;
/** خلفية كل تقدير */
export const RATE_BG = ["#DCEBD9", "#D5E7F3", "#D3E8E7", "#F6E7C4", "#F3DCCB", "#F8DAD3"];
export const ratePill = (r: number, s: number) => `<span style="flex:none;border-radius:99px;padding:1px ${s < 13 ? 7 : 11}px;font-size:${s}px;font-weight:700;white-space:nowrap;background:${RATE_BG[r]};color:${RATE_COLORS[r]}">${RATES[r]}</span>`;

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
  const hh = Math.min(49, Math.floor(480 / Math.max(1, o.rows.length)));
  const small = hh < 30;
  const cell = small ? 7 : 9;
  return page(
    794,
    1123,
    "background:#fff",
    `${head(c, o.kind, circleTitle(c.name), o.teacher ? `المعلم: ${o.teacher}` : "")}<div style="padding:22px 48px 0;font-size:14px;line-height:1.6"><div style="display:flex;align-items:flex-end;justify-content:space-between;gap:24px"><div>${h2(o.title, 28)}<p style="margin:2px 0 0;font-size:16px">${esc(o.text)}</p></div><div style="display:flex;gap:30px;text-align:center;line-height:1.3;white-space:nowrap">${o.numbers.map(([n, t]) => `<div><b style="font-size:32px;color:${c.color}">${esc(n)}</b><br>${esc(t)}</div>`).join("")}</div></div>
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
      .join("")}</div>${o.rows.length < 20 ? `<div style="margin-top:20px">${h2("ملاحظات", 18)}</div><div style="border-bottom:1.5px dotted ${D};height:28px"></div><div style="border-bottom:1.5px dotted ${D};height:32px;margin-left:112px"></div>` : ""}</div>${footSupport(o.note)}`
  );
}

/* ---------- الحلقة في أسبوع أو شهر: الحضور والتسميع معًا ---------- */
export interface CirclePart {
  pages: number;
  rate: number | null;
  /** من أين إلى أين، سطر صغير تحت التقدير */
  at?: string;
}
export interface CircleTasmeeRow {
  name: string;
  days: DayMark[];
  pct: string;
  h: CirclePart;
  m: CirclePart;
  owed: number;
  points: string;
  state: "g" | "o" | "r";
}
export interface CircleTasmee {
  kind: string;
  circle: CircleRef;
  teacher: string | null;
  sub: string;
  numbers: [string, string][];
  rows: CircleTasmeeRow[];
  /** حلقة بلا نقاط: مكان عمود النقاط لمواضع التسميع */
  plain?: boolean;
  good: string;
  bad: string;
  note: string;
}
const halves = (v: number) => (Number.isInteger(v) ? String(v) : Math.floor(v) ? `${Math.floor(v)} ونصف` : "نصف");
export function circleTasmeeReport(o: CircleTasmee): Board {
  const c = o.circle;
  const month = (o.rows[0]?.days.length ?? 0) > 7;
  const G = `26px minmax(0,1fr) ${month ? 142 : 124}px ${o.plain ? "164px 164px 50px" : "122px 122px 62px 46px"}`;
  const hh = Math.min(50, Math.floor(665 / Math.max(1, o.rows.length)));
  const small = hh < 30;
  const dot = month ? 6.5 : 11;
  const part = (p: CirclePart) => `<div style="min-width:0;overflow:hidden"><div style="display:flex;align-items:center;gap:6px;white-space:nowrap">${p.rate === null ? `<span style="font-size:12.5px;color:#6B7D70">لم يسمّع</span>` : `${ratePill(p.rate, small ? 11.5 : 12.5)}<b style="font-size:${small ? 12 : 13}px">${p.pages ? halves(p.pages) : ""}</b>`}</div>${p.at && !small ? `<span style="display:block;font-size:11px;line-height:1.35;white-space:nowrap">${esc(p.at)}</span>` : ""}</div>`;
  return page(
    794,
    1123,
    "background:#fff",
    `${head(c, o.kind, circleTitle(c.name), o.teacher ? `المعلم: ${o.teacher}` : o.sub)}<div style="padding:18px 44px 0;font-size:14px;line-height:1.6"><div style="display:grid;grid-template-columns:repeat(${o.numbers.length},minmax(0,1fr));gap:12px">${o.numbers.map(([n, t]) => `<div style="background:${c.tint};border-radius:18px;padding:8px 4px;text-align:center;line-height:1.35;white-space:nowrap"><b style="display:block;font-size:${n.length > 7 ? 19 : 26}px;color:${c.color}">${esc(n)}</b>${esc(t)}</div>`).join("")}</div>
<div style="display:grid;grid-template-columns:${G};gap:0 8px;font-weight:700;border-bottom:2.5px solid ${D};margin-top:16px;padding-bottom:6px;font-size:13px">${["", "الطالب", "الحضور", "الحفظ", "المراجعة", "التعويض", ...(o.plain ? [] : ["النقاط"])].map((x) => `<span>${x}</span>`).join("")}</div>${o.rows
      .map((r, i) => {
        const no = r.state === "o" ? "" : `border-radius:50%;background:${r.state === "g" ? "#DDB465" : "#F2C9BE"};`;
        return `<div style="display:grid;grid-template-columns:${G};gap:0 8px;align-items:center;height:${hh}px;border-bottom:1px solid #D5DFD6;font-size:${small ? 12.5 : 14}px;line-height:1.3"><b style="width:24px;height:${small ? 18 : 24}px;display:flex;align-items:center;justify-content:center;font-size:12.5px;${no}">${i + 1}</b><b style="white-space:nowrap;overflow:hidden">${esc(r.name)}</b><div style="display:flex;align-items:center;gap:6px"><div style="display:grid;grid-template-columns:repeat(${month ? Math.max(8, Math.ceil(r.days.length / 2)) : Math.max(5, r.days.length)},${dot}px);gap:2px">${r.days.map((k) => `<span style="width:${dot}px;height:${dot}px;border-radius:3px;background:${k === "present" ? GRN : k === "late" ? "#DDB465" : k === "excused" ? "#8FA9CF" : k === "absent" ? "#D9775F" : "#E6ECE4"}"></span>`).join("")}</div><b style="font-size:12px;margin-right:auto">${esc(r.pct)}</b></div>${part(r.h)}${part(r.m)}<b style="font-size:12.5px;white-space:nowrap;color:${r.owed ? "#8A5A0A" : "#8A9B8F"}">${halves(r.owed)}</b>${o.plain ? "" : `<b>${esc(r.points)}</b>`}</div>`;
      })
      .join("")}
<div style="display:flex;gap:16px;margin-top:9px;font-size:12.5px;white-space:nowrap">${([[GRN, "حاضر"], ["#DDB465", "متأخر"], ["#8FA9CF", "مستأذن"], ["#D9775F", "غائب"]] as const).map(([k, t]) => `<span style="display:flex;align-items:center;gap:5px"><span style="width:11px;height:11px;border-radius:3px;background:${k}"></span>${t}</span>`).join("")}<span style="margin-right:auto">الحفظ والمراجعة والتعويض بالأوجه</span></div></div>
<div style="position:absolute;right:44px;left:156px;bottom:48px;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px;font-size:14px">${(
      [
        ["#DDB465", icon("تكريم", D, 34, 3), "نكرّمهم", o.good],
        ["#F8E3DD", icon("اتصال", RED, 34, 3), "نتواصل مع أهلهم", o.bad],
      ] as const
    )
      .map(([bg, ic, t, s]) => `<div style="background:${bg};border-radius:18px;padding:11px 18px;display:flex;gap:13px;align-items:center;min-height:70px;box-sizing:border-box">${ic}<div style="line-height:1.45">${h2(t, 17)}${esc(s)}</div></div>`)
      .join("")}</div>${footSupport(o.note, 44)}`
  );
}

export interface AllReport {
  title: string;
  sub: string;
  numbers: [string, string][];
  question: string;
  prev: string | null;
  unit: string;
  v: { circle: CircleRef; value: number; students: number; attendance: number; /** معدل التسميع، وnull إن لم يُسجَّل. يغيب في تقرير الاختبار */
    tasmee?: number | null; diff: number | null }[];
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
    `<div style="position:relative;height:176px;background:${D};color:#F6EFE2;overflow:hidden"><div aria-hidden="true" style="position:absolute;inset:0;opacity:.1;background:url(${asset("pattern-sage")}) 0 0/110px 57.9px"></div>${logos("sage", 126, "position:absolute;right:36px;top:25px")}<div style="position:absolute;right:334px;top:0;height:176px;display:flex;flex-direction:column;justify-content:center"><b style="font-size:34px;line-height:1.35">${esc(o.title)}</b><span style="font-size:18px">${esc(o.sub)}</span></div><div style="position:absolute;left:44px;top:0;height:176px;display:flex;gap:30px;align-items:center;text-align:center;line-height:1.3">${o.numbers.map(([n, t]) => `<div><b style="font-size:${n.length > 5 ? 23 : 40}px;white-space:nowrap;color:#DDB465">${esc(n)}</b><br><span style="font-size:15px">${esc(t)}</span></div>`).join("")}</div></div>
<div style="padding:18px 44px 0;font-size:15px;line-height:1.5"><div style="display:flex;justify-content:space-between;align-items:baseline">${h2(o.question, 23)}<span style="font-size:13px">${o.prev ? `الزيادة والنقص عن ${esc(o.prev)}` : ""}</span></div><div style="display:flex;justify-content:space-between;margin-top:-30px">${V.map((x) => {
      const h = Math.round(208 + ((x.value - mn) / (mx - mn || 1)) * 120);
      return `<div style="width:${w}px;display:flex;flex-direction:column;justify-content:flex-end;height:462px"><div style="position:relative;width:${w}px;height:${h}px"><svg viewBox="0 0 134 ${h}" width="${w}" height="${h}" preserveAspectRatio="none" aria-hidden="true" style="position:absolute;left:0;top:0"><path d="M0 ${h}V83C0 35 40 17 67 0C94 17 134 35 134 83V${h}Z" fill="${x.circle.color}"/></svg>${img(shamsa(x.circle.i, "w"), 50, `position:absolute;left:${w / 2 - 25}px;top:46px`)}<b style="position:absolute;left:0;right:0;bottom:6px;text-align:center;color:#fff;font-size:32px;line-height:1.2">${x.value}${o.unit}</b></div><div style="text-align:center;padding-top:8px;line-height:1.55;height:78px"><b style="font-size:18px">${esc(x.circle.short)}</b><br>${x.tasmee === undefined ? `<span style="font-size:13px">${nStudents(x.students)}، حضور ${x.attendance}%</span>` : `<b style="display:inline-block;border-radius:99px;padding:0 12px;font-size:14px;background:${x.circle.tint};color:${x.circle.color}">${x.tasmee === null ? "لا تسميع" : `التسميع ${x.tasmee}`}</b>`}${x.diff === null ? "" : `<br><b style="font-size:13px;color:${x.diff < 0 ? RED : GRN}">${x.diff === 0 ? "كما هو" : `${x.diff < 0 ? "نقص" : "زاد"} ${Math.abs(x.diff)}`}</b>`}</div></div>`;
    }).join("")}</div>
<div style="display:grid;grid-template-columns:repeat(${Math.max(1, o.cards.length)},minmax(0,1fr));gap:16px;margin:14px 0 0;padding-left:112px">${o.cards.map((k) => `<div style="border-radius:16px;background:${k.bg};padding:10px 16px;display:flex;gap:14px;align-items:center">${img(shamsaSmall(k.circle.i), 40)}<div style="line-height:1.45"><b style="font-size:17px">${esc(k.title)}</b><br><span style="font-size:14px">${esc(k.text)}</span></div></div>`).join("")}</div></div>${support(96, "left:44px;bottom:10px")}`
  );
}
