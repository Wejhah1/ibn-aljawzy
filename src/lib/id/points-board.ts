import { asset } from "./circles";
import { esc, img, logos, page, type Board } from "./boards";
import { foot, icon } from "./report-boards";
import { LEVELS } from "./levels";
import { fmt } from "./words";
import { nPages } from "@/lib/plan";
import type { IconName } from "./icons";
import type { ManualPoint, PointRules } from "@/lib/points";

/** قائمة النقاط لتعليقها في المسجد: تُبنى من القيم المحفوظة نفسها، وما قيمته صفر لا يظهر. */
const D = "#12392B";
const SAND = "#F6EFE2";
const GOLD = "#DDB465";
const GRN = "#307036";
const RED = "#A8321E";
const W = 794;
const H = 1123;
const HEAD = 196;
const LEVEL_BOX = 152;

interface Item {
  icon: IconName;
  text: string;
  points: number;
}
const more = (r: PointRules): Item[] => {
  const it = (text: string, v: number): Item => ({ icon: "وجه", text, points: r.moreMax ? v : 0 });
  if (r.more0 === r.more1 && r.more1 === r.more2) return [it("كل نصف وجه تزيده", r.more0)];
  return [it("كل نصف وجه تزيده، ومنهجك أقل من وجه", r.more0), it("كل نصف وجه تزيده، ومنهجك وجه أو وجه ونصف", r.more1), it("كل نصف وجه تزيده، ومنهجك وجهان فأكثر", r.more2)];
};
export interface PointsBoardData {
  season: string;
  rules: PointRules;
  attendance: { pointsPresent: number; pointsLate: number; pointsExcused: number; pointsAbsent: number };
  manual: ManualPoint[];
}

function sections({ rules: r, attendance: a, manual }: PointsBoardData) {
  const all: [string, Item[]][] = [
    ["الحضور", [
      { icon: "حاضر", text: "حضرت في الوقت", points: a.pointsPresent },
      { icon: "متأخر", text: "حضرت متأخرًا", points: a.pointsLate },
      { icon: "مستأذن", text: "استأذنت", points: a.pointsExcused },
      { icon: "غائب", text: "غبت بلا عذر", points: a.pointsAbsent },
    ]],
    ["الحفظ", [
      { icon: "حفظ", text: "أتممت حفظ يومك", points: r.hifz },
      { icon: "تسميع", text: "سمّعت بتقدير ممتاز", points: r.best },
      { icon: "تراجع", text: "لم تحفظ درسك", points: r.hifzFail },
      ...more(r),
    ]],
    ["المراجعة", [
      { icon: "مراجعة", text: "أتممت مراجعة يومك", points: r.murajaa },
      { icon: "وجه", text: "كل وجه تزيده في المراجعة", points: r.mMoreMax ? r.mMore : 0 },
      { icon: "تراجع", text: "لم تراجع", points: r.murajaaFail },
    ]],
    ["يمنحها المشرفون", manual.map((m) => ({ icon: "تكريم", text: m.t, points: m.p }))],
  ];
  const upTo = (v: number, on: number) => (v && on ? `تُحسب الزيادة حتى ${nPages(v).replace(/^وجهان/, "وجهين")} في اليوم` : "");
  const note: Record<string, string> = { الحفظ: upTo(r.moreMax / 2, r.more0 + r.more1 + r.more2), المراجعة: upTo(r.mMoreMax, r.mMore) };
  const plus = all.map(([t, L]) => ({ title: t, note: note[t] ?? "", minus: false, items: L.filter((x) => x.points > 0) }));
  const minus = { title: "ما يُنقص نقاطك", note: "", minus: true, items: all.flatMap(([, L]) => L.filter((x) => x.points < 0)) };
  return [...plus, minus].filter((s) => s.items.length);
}

/** عنوان، أو سطر فيه بندان */
type Line = { title: string; note: string; minus: boolean } | { items: Item[]; minus: boolean };
/** أقل ارتفاع للسطر، ويكبر حتى يملأ الورقة */
const TITLE = 42;
const ROW = 44;
const TALL = 82;
const GAP = 8;

export function pointsBoards(o: PointsBoardData): Board[] {
  const lines: Line[] = sections(o).flatMap((s) => [
    { title: s.title, note: s.note, minus: s.minus },
    ...Array.from({ length: Math.ceil(s.items.length / 2) }, (_, k) => ({ items: s.items.slice(k * 2, k * 2 + 2), minus: s.minus })),
  ]);
  if (!lines.length) return [];
  const size = (l: Line) => ("title" in l ? TITLE : ROW + GAP);
  const room = H - HEAD - 18 - 50;
  const pages: Line[][] = [[]];
  let used = 0;
  lines.forEach((l, i) => {
    // العنوان لا يبقى وحده آخر الصفحة
    const need = size(l) + ("title" in l && lines[i + 1] ? size(lines[i + 1]) : 0);
    if (used + need > room) {
      pages.push([]);
      used = 0;
    }
    pages.at(-1)!.push(l);
    used += size(l);
  });
  const levels = used + LEVEL_BOX <= room;

  return pages.map((L, p) => {
    const last = p === pages.length - 1;
    const rows = L.filter((l) => !("title" in l)).length;
    const free = room - (last && levels ? LEVEL_BOX : 0) - (L.length - rows) * TITLE;
    const hh = Math.min(TALL, Math.floor(free / Math.max(1, rows)) - GAP);
    const cell = (x: Item, wide: boolean) => {
      const tone = x.points < 0 ? RED : GRN;
      const big = Math.min(hh < 56 ? 16.5 : 18, x.text.length > 46 ? 13 : x.text.length > 24 ? 14.5 : 18);
      const box = Math.min(38, hh - 10);
      return `<div style="${wide ? "grid-column:1/-1;" : ""}min-width:0;height:${hh}px;box-sizing:border-box;border-radius:18px;background:${x.points < 0 ? "#F8E3DD" : "#E9F2E6"};display:flex;align-items:center;gap:13px;padding:0 16px 0 12px;line-height:1.4"><span style="width:${box}px;height:${box}px;border-radius:11px;background:#fff;display:flex;align-items:center;justify-content:center;flex:none">${icon(x.icon, tone, 24, 3.6)}</span><b style="flex:1;min-width:0;font-size:${wide ? Math.max(big, 16) : big}px;overflow-wrap:anywhere">${esc(x.text)}</b><b dir="ltr" style="flex:none;min-width:58px;box-sizing:border-box;padding:2px 10px;border-radius:99px;text-align:center;font-size:${hh < 56 ? 19 : 22}px;background:${x.points < 0 ? RED : GOLD};color:${x.points < 0 ? "#fff" : D}">${x.points > 0 ? "+" : ""}${x.points}</b></div>`;
    };
    const body = L.map((l) =>
      "title" in l
        ? `<div style="height:${TITLE}px;display:flex;align-items:center;gap:12px;box-sizing:border-box;padding-top:2px"><b style="font-size:21px;color:${l.minus ? RED : D}">${esc(l.title)}</b><span style="flex:1;height:2px;border-radius:9px;background:${l.minus ? "#EBC6BB" : "#D5DFD6"}"></span>${l.note ? `<span style="font-size:13px">${esc(l.note)}</span>` : ""}</div>`
        : `<div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;margin-bottom:${GAP}px">${l.items.map((x) => cell(x, l.items.length === 1)).join("")}</div>`
    ).join("");
    const foots = `<div style="position:absolute;right:48px;left:48px;bottom:50px;height:${LEVEL_BOX - 14}px;border-radius:24px;background:${GRN};color:#fff;box-sizing:border-box;padding:9px 20px;line-height:1.35"><b style="display:block;font-size:18px;text-align:center">كل مستوى تتفتح بتلات أكثر</b><div style="display:grid;grid-template-columns:repeat(${LEVELS.length},minmax(0,1fr));gap:8px;margin-top:5px;text-align:center;font-size:13px">${LEVELS.map(
      (v, k) => `<div><span style="width:60px;height:60px;margin:0 auto 3px;border-radius:50%;background:${D};display:flex;align-items:center;justify-content:center">${img(`L${k + 1}`, 52)}</span><b>${k ? `من ${fmt(v)}` : "من أول نقطة"}</b></div>`
    ).join("")}</div></div>`;
    return page(
      W,
      H,
      "background:#fff",
      `<div style="position:relative;height:${HEAD}px;background:${D};color:${SAND};overflow:hidden"><div aria-hidden="true" style="position:absolute;inset:0;opacity:.07;background:url(${asset("pattern-sage")}) 0 0/130px 68.4px"></div><div style="position:absolute;left:-80px;top:-70px;opacity:.13">${img("SH3", 340)}</div>${logos("sage", 122, "position:absolute;right:40px;top:37px")}<div style="position:absolute;right:332px;left:48px;top:0;height:${HEAD}px;display:flex;flex-direction:column;justify-content:center"><b style="font-size:42px;line-height:1.3;color:${GOLD}">كيف تجمع نقاطك؟</b><span style="font-size:19px;line-height:1.6">${esc(o.season)}</span></div></div><div style="padding:18px 48px 0">${body}</div>${last && levels ? foots : ""}${foot(pages.length > 1 ? `صفحة ${p + 1} من ${pages.length}` : "بارك الله في جهدك")}`
    );
  });
}
