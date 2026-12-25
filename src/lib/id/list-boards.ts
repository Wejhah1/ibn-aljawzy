import { asset, circleRef, shamsaSmall } from "./circles";
import { esc, img, page, type Board, type CircleRef } from "./boards";
import { foot, head } from "./report-boards";
import { fmt, nDays, nStudents } from "./words";

/** كشوف الأسماء على ورق A4: كشف الموسم، وحضور اليوم، وأسماء الحلقة، ونتائج الاختبار. */
const D = "#12392B";
const SAND = "#F6EFE2";
const GOLD = "#DDB465";
const GRN = "#307036";
const RED = "#A8321E";
const AMB = "#7A5200";
const BLU = "#233A76";
const SOFT = "#48604F";
const LINE = "#D5DFD6";
const W = 794;
const H = 1123;
const ELL = "white-space:nowrap;overflow:hidden;text-overflow:ellipsis";

type Col = [label: string, width: string, center?: boolean];
const table = (cols: Col[], rows: string[][], hh: number, c: CircleRef, from = 0) => {
  const G = `display:grid;grid-template-columns:${cols.map((x) => x[1]).join(" ")};gap:0 8px;align-items:center;padding:0 12px`;
  const cell = (s: string, k: number) => `<div style="min-width:0;${ELL};${cols[k][2] ? "text-align:center" : ""}">${s}</div>`;
  return `<div style="border-radius:16px;overflow:hidden;border:1.5px solid ${LINE};line-height:1.4"><div style="${G};background:${c.color};color:#fff;height:36px;font-weight:700;font-size:13px">${cols.map((x, k) => cell(esc(x[0]), k)).join("")}</div>${rows
    .map((r, i) => `<div style="${G};height:${hh}px;font-size:${hh < 28 ? 13 : 14.5}px;background:${(i + from) % 2 ? "#F4F8F2" : "#fff"}">${r.map(cell).join("")}</div>`)
    .join("")}</div>`;
};
const numbers = (L: [string, string, string?][], c: CircleRef) =>
  `<div style="display:grid;grid-template-columns:repeat(${L.length},minmax(0,1fr));gap:10px;margin-bottom:14px">${L.map(([v, t, color]) => `<div style="background:${c.tint};border-radius:14px;height:60px;display:flex;align-items:center;justify-content:center;gap:9px;line-height:1.2"><b style="font-size:${v.length > 5 ? 20 : 25}px;color:${color ?? c.color}">${esc(v)}</b><span style="font-size:13px">${esc(t)}</span></div>`).join("")}</div>`;
const bar = (pct: number, color: string, bg: string, w = "100%") => `<div style="width:${w};height:9px;border-radius:99px;background:${bg};overflow:hidden"><div style="width:${pct}%;height:9px;border-radius:99px;background:${color}"></div></div>`;
/** يقسم القائمة على الصفحات، ويضغط الصفوف قليلًا بدل صفحة أخيرة فيها أسماء معدودة */
function split<T>(rows: T[], room: number, tall = 42, low = 26) {
  const most = Math.floor(room / low);
  const per = rows.length <= most ? Math.max(1, rows.length) : Math.floor(room / 31);
  const pages = Math.max(1, Math.ceil(rows.length / per));
  return Array.from({ length: pages }, (_, p) => ({ rows: rows.slice(p * per, p * per + per), from: p * per, hh: Math.min(tall, Math.floor(room / per)), page: p + 1, pages }));
}
const sheet = (c: CircleRef, small: string, title: string, under: string, body: string, note: string) => page(W, H, "background:#fff", `${head(c, small, title, under)}<div style="padding:18px 48px 0;font-size:14px;line-height:1.6">${body}</div>${foot(note)}`);
const pageNote = (p: number, n: number) => (n > 1 ? `صفحة ${p} من ${n}` : "");

/* ---------- كشف الموسم ---------- */
export interface SeasonRow {
  id: string;
  code: string;
  name: string;
  circleId: string | null;
  circle: string | null;
  groupId: string | null;
  present: number;
  late: number;
  excused: number;
  absent: number;
  /** لا نسبة لمن لم يُسجَّل حضوره بعد */
  rate: number | null;
  points: number;
  flags: string[];
  /** كم يومًا سمّع، ودرجات حفظه ومراجعته من 100 */
  heard: number;
  h: number[];
  m: number[];
}
const mean = (a: number[]) => (a.length ? Math.round(a.reduce((x, y) => x + y, 0) / a.length) : null);
/** معدل التسميع من 100: لطالب أو لمجموعة، ولا شيء لمن لم يسمّع */
export const scoreOf = (L: Pick<SeasonRow, "h" | "m">[], part?: "h" | "m") => mean(L.flatMap((r) => (part ? r[part] : [...r.h, ...r.m])));
/** نسبة المجموعة كلها، لا متوسط نسب طلابها، فتطابق تقارير الحلقات. والمستأذن لا يُحسب عليه. */
export function rateOf(L: Pick<SeasonRow, "present" | "late" | "absent">[]) {
  const came = L.reduce((n, r) => n + r.present + r.late, 0);
  const all = came + L.reduce((n, r) => n + r.absent, 0);
  return all ? Math.round((came / all) * 100) : null;
}
export const pct = (v: number | null) => (v === null ? "لم يُسجّل" : `${v}%`);
export const BANDS = [
  { key: "a", label: "90% فأكثر", min: 90, max: 100, color: GRN },
  { key: "b", label: "75% إلى 89%", min: 75, max: 89, color: "#8DB58F" },
  { key: "c", label: "50% إلى 74%", min: 50, max: 74, color: GOLD },
  { key: "d", label: "أقل من 50%", min: 0, max: 49, color: "#C9654F" },
] as const;
/** معدل التسميع بأسماء التقديرات نفسها */
export const TASMEE_BANDS = [
  { key: "a", label: "ممتاز", min: 95, max: 100, color: GRN },
  { key: "b", label: "جيد جدًا", min: 85, max: 94, color: "#8DB58F" },
  { key: "c", label: "جيد", min: 75, max: 84, color: GOLD },
  { key: "d", label: "مقبول", min: 65, max: 74, color: "#D39A6A" },
  { key: "f", label: "ضعيف", min: 1, max: 64, color: "#C9654F" },
  { key: "e", label: "لم يسمّع", min: 0, max: 0, color: "#9FB3A5" },
] as const;
export const inBand = (r: SeasonRow, key: string, tasmee = false) => {
  const b = (tasmee ? TASMEE_BANDS : BANDS).find((x) => x.key === key);
  const v = tasmee ? (scoreOf([r]) ?? 0) : r.rate;
  return !b || (v !== null && v >= b.min && v <= b.max);
};
/** الحلقات بترتيب نسبة الحضور */
export function circlesOf(rows: SeasonRow[]) {
  const m = new Map<string, SeasonRow[]>();
  for (const r of rows) m.set(r.circle ?? "", [...(m.get(r.circle ?? "") ?? []), r]);
  return [...m].map(([name, L]) => ({ id: L[0].circleId, name, ref: circleRef(name || "بلا حلقة"), rows: L, rate: rateOf(L), score: scoreOf(L), avg: Math.round(L.reduce((n, r) => n + r.points, 0) / L.length) })).sort((a, b) => (b.rate ?? -1) - (a.rate ?? -1));
}

export interface SeasonSheets {
  season: string;
  /** «من 1/7 إلى 15/7» */
  period: string;
  days: number;
  rows: SeasonRow[];
  /** صفحة لكل حلقة، بعد صفحة الخلاصة */
  byCircle: boolean;
  /** ما يُكتب فوق الجدول الواحد */
  title: string;
  note: string;
}
const flagText = (r: SeasonRow) => (r.flags.length ? ` <span style="font-size:11px;color:${RED}">${esc(r.flags.join("، "))}</span>` : "");
function list(o: SeasonSheets, rows: SeasonRow[], c: CircleRef, title: string, withCircle: boolean): Board[] {
  // عمودا التسميع يظهران متى سُجّل تسميع في الفترة، فلا تُطبع أعمدة فارغة
  const tas = o.rows.some((r) => r.heard);
  // قائمة الكل ضيقة بعمود الحلقة، فيُكتفى فيها بما يهم
  const lean = tas && withCircle;
  const cols: Col[] = [
    ["م", "24px", true],
    ["الاسم", "minmax(0,1fr)"],
    ...(withCircle ? ([["الحلقة", tas ? "92px" : "104px"]] as Col[]) : []),
    ...(lean ? [] : ([["حاضر", "38px", true]] as Col[])),
    ["متأخر", "40px", true],
    ...(lean ? [] : ([["بعذر", "36px", true]] as Col[])),
    ["غائب", "36px", true],
    withCircle || tas ? ["الحضور", "48px", true] : ["نسبة الحضور", "104px"],
    ...(tas ? ([["سمّع", "38px", true], ["التسميع", "82px"]] as Col[]) : []),
    ["النقاط", tas ? "46px" : "54px", true],
  ];
  const score = scoreOf(rows);
  const sum = (k: "present" | "late" | "excused" | "absent") => rows.reduce((n, r) => n + r[k], 0);
  return split(rows, 808).map((p) =>
    sheet(
      c,
      `كشف الموسم، ${o.season}`,
      title,
      `${o.period}، ${nDays(o.days)}`,
      `${numbers([[pct(rateOf(rows)), "الحضور"], ...(tas ? ([[score === null ? "لا يوجد" : String(score), "التسميع"]] as [string, string][]) : []), [fmt(rows.length), tas ? "طالب" : "عدد الطلاب"], [fmt(sum("late")), "تأخر", AMB], [fmt(sum("excused")), "بعذر", BLU], [fmt(sum("absent")), "غياب", RED]], c)}${table(
        cols,
        p.rows.map((r, i) => {
          const rc = circleRef(r.circle);
          const own = scoreOf([r]);
          const z = (v: number, color: string) => (v ? `<b style="color:${color}">${v}</b>` : `<span style="color:#8A9B8F">0</span>`);
          return [
            `<span style="font-size:12px;color:${SOFT}">${p.from + i + 1}</span>`,
            `<b${(withCircle || tas) && r.name.length > 25 ? ` style="font-size:${r.name.length > 36 ? 10.5 : 12.5}px"` : ""}>${esc(r.name)}</b>${flagText(r)}`,
            ...(withCircle ? [`<div style="display:flex;align-items:center;gap:6px;font-size:13px">${img(shamsaSmall(rc.i), 18)}${esc(rc.short)}</div>`] : []),
            ...(lean ? [] : [z(r.present, GRN)]),
            z(r.late, AMB),
            ...(lean ? [] : [z(r.excused, BLU)]),
            z(r.absent, RED),
            r.rate === null ? `<span style="font-size:12px;color:${SOFT}">لم يُسجّل</span>` : withCircle || tas ? `<b>${r.rate}%</b>` : `<div style="display:flex;align-items:center;gap:7px">${bar(r.rate, c.color, c.tint, "56px")}<b style="font-size:13px">${r.rate}%</b></div>`,
            ...(tas ? [z(r.heard, GRN), own === null ? `<span style="font-size:12px;color:${SOFT}">لم يسمّع</span>` : `<div style="display:flex;align-items:center;gap:7px">${bar(own, own < 70 ? RED : c.color, c.tint, "44px")}<b style="font-size:13px${own < 70 ? `;color:${RED}` : ""}">${own}</b></div>`] : []),
            `<b>${fmt(r.points)}</b>`,
          ];
        }),
        p.hh,
        c,
        p.from
      )}`,
      pageNote(p.page, p.pages) || o.note
    )
  );
}
function cover(o: SeasonSheets): Board {
  const C = circlesOf(o.rows);
  const all = circleRef(null);
  const h2 = (t: string) => `<b style="display:block;font-size:20px;line-height:1.4;margin:0 0 10px">${t}</b>`;
  const rh = Math.min(47, Math.floor(400 / Math.max(1, C.length)));
  const rated = o.rows.filter((r) => r.rate !== null).length;
  const tas = o.rows.some((r) => r.heard);
  const bands = BANDS.map((b) => ({ ...b, n: o.rows.filter((r) => inBand(r, b.key)).length }));
  const box = (bg: string, title: string, L: [string, string][], none: string) =>
    `<div style="background:${bg};border-radius:18px;padding:14px 20px;height:158px;box-sizing:border-box">${h2(title)}<div style="display:grid;gap:5px;font-size:15px;line-height:1.5">${L.map(([n, v]) => `<div style="display:flex;justify-content:space-between;gap:10px"><span style="min-width:0;${ELL}">${esc(n)}</span><b style="flex:none">${esc(v)}</b></div>`).join("") || none}</div></div>`;
  const best = [...o.rows].filter((r) => r.points > 0).sort((a, b) => b.points - a.points).slice(0, 3);
  const top = o.rows.filter((r) => r.heard).sort((a, b) => scoreOf([b])! - scoreOf([a])! || b.heard - a.heard).slice(0, 3);
  const away = [...o.rows].filter((r) => r.absent > 0).sort((a, b) => b.absent - a.absent || (a.rate ?? 0) - (b.rate ?? 0)).slice(0, 3);
  return page(
    W,
    H,
    "background:#fff",
    `<div style="position:relative;height:250px;background:${D};color:${SAND};overflow:hidden"><div aria-hidden="true" style="position:absolute;inset:0;opacity:.07;background:url(${asset("pattern-sage")}) 0 0/130px 68.4px"></div><div style="position:absolute;left:-90px;top:-60px;opacity:.12">${img("SH3", 380)}</div>${img("primary-sage", 186, "position:absolute;right:44px;top:32px")}<div style="position:absolute;right:256px;left:48px;top:0;height:250px;display:flex;flex-direction:column;justify-content:center"><b style="font-size:46px;line-height:1.3;color:${GOLD}">كشف الموسم</b><b style="font-size:24px;line-height:1.5">${esc(o.season)}</b><span style="font-size:17px">${esc(o.period)}</span></div></div>
<div style="padding:22px 48px 0;font-size:14px;line-height:1.6">${numbers([[pct(rateOf(o.rows)), "الحضور"], tas ? [String(scoreOf(o.rows)), "معدل التسميع"] : [fmt(o.rows.reduce((n, r) => n + r.points, 0)), "مجموع النقاط"], [fmt(o.rows.length), "عدد الطلاب"], [fmt(o.days), "أيام الدراسة"]], all)}
<div style="display:flex;justify-content:space-between;align-items:baseline;margin-top:20px">${h2(tas ? "حضور الحلقات وتسميعها" : "حضور الحلقات")}<div style="display:flex;font-size:13px;gap:12px">${tas ? `<span style="width:74px;text-align:left">التسميع</span>` : ""}<span style="width:74px;text-align:left;white-space:nowrap">متوسط النقاط</span></div></div>${C.map(
      (x) =>
        `<div style="display:grid;grid-template-columns:34px 176px minmax(0,1fr) 62px ${tas ? "74px " : ""}74px;gap:0 12px;align-items:center;height:${rh}px;line-height:1.3">${img(shamsaSmall(x.ref.i), Math.min(34, rh - 6))}<div style="${ELL}"><b style="font-size:16px">${esc(x.ref.short)}</b> <span style="font-size:12.5px">${nStudents(x.rows.length)}</span></div><div style="height:16px;border-radius:99px;background:${x.ref.tint};overflow:hidden"><div style="width:${x.rate ?? 0}%;height:16px;border-radius:99px;background:${x.ref.color}"></div></div><b style="font-size:${x.rate === null ? 12 : 18}px;color:${x.ref.color}">${pct(x.rate)}</b>${tas ? `<b style="font-size:${x.score === null ? 12 : 18}px;text-align:left;color:${x.ref.color}">${x.score ?? "لم يُسجّل"}</b>` : ""}<b style="font-size:16px;text-align:left">${fmt(x.avg)}</b></div>`
    ).join("")}
<div style="margin-top:20px">${h2("كم حضر كل طالب؟")}</div>${
      rated
        ? `<div style="display:flex;gap:3px;height:22px;border-radius:99px;overflow:hidden">${bands.filter((b) => b.n).map((b) => `<div style="flex:${b.n} 1 0;background:${b.color}"></div>`).join("")}</div><div style="display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;margin-top:9px;font-size:13.5px;line-height:1.45">${bands.map((b) => `<div style="display:flex;gap:7px"><span style="width:11px;height:11px;border-radius:50%;margin-top:4px;flex:none;background:${b.color}"></span><div>${b.label}<br><b>${nStudents(b.n)}</b></div></div>`).join("")}</div>`
        : "لم يُسجّل حضور في هذه الفترة."
    }
<div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px;margin-top:22px">${tas ? box("#E1EFDD", "الأعلى تسميعًا", top.map((r) => [r.name, String(scoreOf([r]))]), "") : box("#F5E6C8", "الأعلى نقاطًا", best.map((r) => [r.name, fmt(r.points)]), "لا نقاط بعد.")}${box("#F8E3DD", "الأكثر غيابًا", away.map((r) => [r.name, nDays(r.absent)]), "لم يغب أحد.")}</div></div>${foot(o.note)}`
  );
}
export function seasonSheets(o: SeasonSheets): Board[] {
  if (!o.rows.length) return [];
  const C = circlesOf(o.rows);
  if (C.length === 1) return list(o, o.rows, C[0].ref, C[0].name ? `حلقة ${C[0].ref.name}` : "بلا حلقة", false);
  if (!o.byCircle) return list(o, o.rows, circleRef(null), o.title, true);
  const rank = (i: number) => (i < 0 ? 99 : i);
  return [cover(o), ...C.sort((a, b) => rank(a.ref.i) - rank(b.ref.i)).flatMap((x) => list(o, x.rows, x.ref, x.name ? `حلقة ${x.ref.name}` : "بلا حلقة", false))];
}

/* ---------- حضور يوم لحلقة ---------- */
const STATE: Record<string, [string, string, string]> = {
  present: ["حاضر", GRN, "#E1EFDD"],
  late: ["متأخر", AMB, "#F5E6C8"],
  excused: ["بعذر", BLU, "#D3E1F0"],
  absent: ["غائب", RED, "#F8E3DD"],
};
export function daySheets(o: { circle: string | null; date: string; rows: { name: string; code: string; group: string; status: string | null }[] }): Board[] {
  const c = circleRef(o.circle);
  const n = (s: string | null) => fmt(o.rows.filter((r) => r.status === s).length);
  const grouped = o.rows.some((r) => r.group);
  const rest = o.rows.filter((r) => !r.status).length;
  return split(o.rows, 808).map((p) =>
    sheet(
      c,
      "كشف الحضور",
      o.circle ? `حلقة ${c.name}` : "بلا حلقة",
      o.date,
      `${numbers([[n("present"), "حاضر", GRN], [n("late"), "متأخر", AMB], [n("excused"), "بعذر", BLU], [n("absent"), "غائب", RED], ...(rest ? ([[fmt(rest), "لم يُسجّل", SOFT]] as [string, string, string][]) : [])], c)}${table(
        [["م", "28px", true], ["الاسم", "minmax(0,1fr)"], ["الرقم", "70px", true], ...(grouped ? ([["المجموعة", "150px"]] as Col[]) : []), ["الحالة", "96px", true]],
        p.rows.map((r, i) => {
          const s = r.status ? STATE[r.status] : null;
          return [String(p.from + i + 1), `<b>${esc(r.name)}</b>`, esc(r.code), ...(grouped ? [esc(r.group.replace(/^مجموعة\s+/, ""))] : []), s ? `<b style="display:inline-block;min-width:66px;border-radius:99px;padding:1px 10px;font-size:13px;background:${s[2]};color:${s[1]}">${s[0]}</b>` : `<span style="font-size:13px;color:${SOFT}">لم يُسجّل</span>`];
        }),
        p.hh,
        c,
        p.from
      )}`,
      pageNote(p.page, p.pages) || nStudents(o.rows.length)
    )
  );
}

/* ---------- أسماء الحلقة أو المجموعة ---------- */
export function rosterSheets(o: { kind: "circle" | "group"; name: string; leader: string | null; students: { full_name: string; code: string }[] }): Board[] {
  const c = o.kind === "circle" ? circleRef(o.name) : { ...circleRef(null), name: o.name };
  const PER = 40;
  const pages = Math.max(1, Math.ceil(o.students.length / PER));
  return Array.from({ length: pages }, (_, p) => {
    const L = o.students.slice(p * PER, p * PER + PER);
    // عمود واحد كبير للحلقة الصغيرة، وعمودان لما زاد
    const wide = L.length <= 16;
    const half = wide ? 16 : Math.ceil(L.length / 2);
    const hh = Math.min(58, Math.floor(900 / half));
    const col = (from: number, to: number) =>
      `<div style="display:grid;align-content:start">${L.slice(from, to)
        .map((s, i) => `<div style="display:flex;align-items:center;gap:12px;height:${hh}px;border-bottom:1px solid ${LINE};line-height:1.35"><b style="width:32px;height:32px;border-radius:50%;background:${c.tint};color:${c.color};display:flex;align-items:center;justify-content:center;font-size:14px;flex:none">${p * PER + from + i + 1}</b><b style="flex:1;min-width:0;font-size:${wide ? 20 : s.full_name.length > 28 ? 13.5 : 16.5}px;${ELL}">${esc(s.full_name)}</b><span style="font-size:13px;color:${SOFT}">${esc(s.code)}</span></div>`)
        .join("")}</div>`;
    return sheet(c, "أسماء الطلاب", `${o.kind === "circle" ? "حلقة" : "مجموعة"} ${c.name}`, o.leader ? `المعلم: ${o.leader}` : nStudents(o.students.length), `<div style="display:grid;grid-template-columns:repeat(${wide ? 1 : 2},minmax(0,1fr));gap:0 34px">${col(0, half)}${wide ? "" : col(half, L.length)}</div>`, pageNote(p + 1, pages) || nStudents(o.students.length));
  });
}

/* ---------- نتائج الاختبار لحلقة، صورة للمشاركة ---------- */
export function examBoard(o: { circle: string; period: string; date: string; students: { name: string; percentage: number | null; statusText: string | null }[] }): Board {
  const known = circleRef(o.circle);
  const L = o.students;
  const done = L.filter((s) => s.percentage !== null);
  const mean = done.length ? `${Math.round(done.reduce((n, s) => n + s.percentage!, 0) / done.length)}%` : "لا نتائج";
  return page(
    W,
    142 + 18 + 74 + 39 + L.length * 44 + 60,
    "background:#fff",
    `${head(known, `نتائج الاختبار، ${o.period}`, o.circle === "بدون حلقة" ? o.circle : `حلقة ${known.name}`, o.date)}<div style="padding:18px 48px 0;font-size:14px;line-height:1.6">${numbers([[mean, "متوسط الحلقة"], [fmt(done.length), "اختبروا"], [fmt(L.length), "عدد الطلاب"]], known)}${table(
      [["م", "28px", true], ["الاسم", "minmax(0,1fr)"], ["النتيجة", "230px"]],
      L.map((s, i) => [
        String(i + 1),
        `<b style="font-size:16px">${esc(s.name)}</b>`,
        s.percentage === null ? `<span style="color:${SOFT}">${esc(s.statusText ?? "لم يختبر")}</span>` : `<div style="display:flex;align-items:center;gap:10px">${bar(Math.min(100, s.percentage), s.percentage < 60 ? RED : known.color, known.tint, "150px")}<b style="font-size:17px;color:${s.percentage < 60 ? RED : known.color}">${s.percentage}%</b></div>`,
      ]),
      44,
      known
    )}</div>${foot("بارك الله في جهدهم")}`
  );
}
