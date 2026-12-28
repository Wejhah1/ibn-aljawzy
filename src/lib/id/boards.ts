import { asset, shamsa, tile, circleTitle } from "./circles";

/**
 * تصاميم الورق كما في الهوية: البطاقات والشهادات والصدارة واللوحات.
 * كل دالة تعيد لوحة بمقاس ثابت بالبكسل (96 نقطة في البوصة)، فتُطبع كما تُرى.
 */
export interface Board {
  w: number;
  h: number;
  html: string;
}
export interface CircleRef {
  i: number;
  /** اسم الشيخ كاملًا */
  name: string;
  short: string;
  color: string;
  tint: string;
}

export const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const D = "#12392B";
const GOLD = "#DDB465";
const SAND = "#F6EFE2";
export const FONT = "var(--font-ibm-plex-sans-arabic),'IBM Plex Sans Arabic',Tahoma,sans-serif";
const fm = (v: number) => v.toLocaleString("en-US");

/* ---------- الباركود: Code 128 ---------- */
const B128 =
  "212222222122222221121223121322131222122213122312132212221213221312231212112232122132122231113222123122123221223211221132221231213212223112312131311222321122321221312212322112322211212123212321232121111323131123131321112313132113132311211313231113231311112133112331132131113123113321133121313121211331231131213113213311213131311123311321331121312113312311332111314111221411431111111224111422121124121421141122141221112214112412122114122411142112142211241211221114413111241112134111111242121142121241114212124112124211411212421112421211212141214121412121111143111341131141114113114311411113411311113141114131311141411131211412211214211232".match(
    /.{6}/g
  )!;
export function barcode(value: string, w: number, h: number) {
  const digits = /^\d+$/.test(value) && value.length % 2 === 0;
  const data = digits ? value.match(/../g)!.map(Number) : [...value].map((c) => c.charCodeAt(0) - 32);
  if (data.some((c) => c < 0 || c > 94 + 5)) return "";
  const start = digits ? 105 : 104;
  const sum = (start + data.reduce((a, v, i) => a + v * (i + 1), 0)) % 103;
  let x = 10;
  let d = "";
  for (const sym of [start, ...data, sum].map((v) => B128[v]).concat("2331112"))
    [...sym].forEach((n, i) => {
      if (i % 2 === 0) d += `M${x} 0h${n}v10h-${n}z`;
      x += Number(n);
    });
  return `<div style="width:${w}px;background:#fff;border-radius:7px;padding:4px 6px 1px;box-sizing:border-box"><svg viewBox="0 0 ${x + 10} 10" width="${w - 12}" height="${h}" preserveAspectRatio="none" shape-rendering="crispEdges" role="img" aria-label="باركود رقم ${esc(value)}" style="display:block;background:#fff"><path d="${d}" fill="#000"/></svg><div dir="ltr" style="text-align:center;font-size:11px;letter-spacing:4px;font-weight:700;line-height:1.35;color:${D}">${esc(value)}</div></div>`;
}

/* ---------- أدوات ---------- */
export const weave = (i: number, o: number, s = 44) =>
  `<div aria-hidden="true" style="position:absolute;inset:0;opacity:${o};background:url(${tile(i)}) 0 0/${i < 0 ? s * 2 : s}px auto"></div>`;
const pattern = (o: number, w: number, k = "pattern-b") =>
  `<div aria-hidden="true" style="position:absolute;inset:0;opacity:${o};background:url(${asset(k)}) 0 0/${w}px ${w * 0.5263}px"></div>`;
export const img = (src: string, w: number, st = "", h: number | "auto" = w) =>
  `<img src="${src.startsWith("/") ? src : asset(src)}" alt="" style="width:${w}px;height:${h === "auto" ? h : `${h}px`};display:block;flex:none;max-width:none;${st}">`;
const logo = (k: Tone, x: number, y: number, w: number) => logosRow(k, w, `position:absolute;left:${x}px;top:${y}px`);
export type Tone = "green" | "white" | "sage" | "x";
/** شعار المجمع وشعار مكنون معًا، بلون يناسب الأرضية. h ارتفاع شعار المجمع، والعرض 2.2 منه. */
export const logos = (k: Tone, h: number, st = "") => {
  const m = Math.round(h * 0.68);
  return `<div style="display:flex;align-items:center;gap:${Math.round(h * 0.14)}px;flex:none;${st}">${img(`primary-${k}`, h)}<span style="width:${h > 150 ? 2 : 1.5}px;height:${Math.round(h * 0.6)}px;background:${LINE[k]};flex:none"></span>${img(`maknoon-${k}`, Math.round(m * 1.296), "", m)}</div>`;
};
/** باركود دعم الحلقات من public/support كما هو، وتحته سطره. st موضعه وw عرضه: 96 بكسل = 2.54 سم على الورق */
export const support = (w: number, st: string) =>
  `<div data-support style="position:absolute;${st};width:${w}px;text-align:center;font-weight:700;font-size:${Math.round(w * 0.145)}px;line-height:1.3">${img("/support/code-small.svg", w)}<span style="display:block;margin-top:2px;white-space:nowrap">لدعم الحلقات</span></div>`;
const LINE: Record<Tone, string> = { green: "#B9C6BC", white: "rgba(255,255,255,.5)", sage: "rgba(195,218,198,.45)", x: "rgba(221,180,101,.5)" };
/** الشعاران في سطر واحد، للبطاقات واللوحات العريضة. w العرض كله. */
export const logosRow = (k: Tone, w: number, st = "") => {
  const lw = Math.round(w * 0.71);
  const h = Math.round(w * 0.17);
  return `<div style="display:flex;align-items:center;justify-content:space-between;width:${w}px;flex:none;${st}">${img(`horizontal-${k}`, lw, "", Math.round(lw * 0.1925))}<span style="width:${w > 250 ? 2 : 1}px;height:${Math.round(h * 0.85)}px;background:${LINE[k]};flex:none"></span>${img(`maknoon-${k}`, Math.round(h * 1.296), "", h)}</div>`;
};
export const archSvg = (w: number, h: number, c: string) => {
  const s = Math.min(w * 0.62, h * 0.8);
  return `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" aria-hidden="true" style="display:block"><path d="M0 ${h}V${s}C0 ${s * 0.42} ${w * 0.3} ${s * 0.2} ${w / 2} 0C${w * 0.7} ${s * 0.2} ${w} ${s * 0.42} ${w} ${s}V${h}Z" fill="${c}"/></svg>`;
};
export const page = (w: number, h: number, style: string, body: string): Board => ({
  w,
  h,
  html: `<div dir="rtl" style="position:relative;width:${w}px;height:${h}px;box-sizing:border-box;overflow:hidden;text-align:start;font-weight:400;font-family:${FONT};font-size:20px;line-height:1.7;color:${D};${style}">${body}</div>`,
});

/* ---------- البطاقات (85.6 × 54 مم) ---------- */
const AW = "path('M0 123V60C0 25 29 12 49 0C69 12 98 25 98 60V123Z')";
const AP = "path('M0 116V56C0 24 28 11 46 0C64 11 92 24 92 56V116Z')";
const shell = (b: string, s: string): Board => ({
  w: 324,
  h: 204,
  html: `<div dir="rtl" style="position:relative;width:324px;height:204px;border-radius:12px;overflow:hidden;line-height:1.5;font-size:11px;text-align:start;font-weight:400;font-family:${FONT};${s}">${b}</div>`,
});
export interface CardData {
  name: string;
  no: string;
  circle: CircleRef;
  photoUrl?: string | null;
}
const nameSize = (n: string, big: number) => (n.length > 34 ? big - 6 : n.length > 26 ? big - 4 : n.length > 20 ? big - 2 : big);
const photo = (url: string | null | undefined, bg: string, fallback: string) =>
  `<div style="position:absolute;right:10px;top:10px;width:98px;height:123px;background:#fff;clip-path:${AW}"></div><div style="position:absolute;right:13px;top:14px;width:92px;height:116px;background:${bg};clip-path:${AP};display:flex;align-items:center;justify-content:center">${url ? `<img src="${esc(url)}" crossorigin="anonymous" alt="" style="width:100%;height:100%;object-fit:cover;max-width:none">` : fallback}</div>`;

export function studentCard({ name, no, circle: c, photoUrl }: CardData, withPhoto = false): Board {
  const n = esc(name);
  if (withPhoto)
    return shell(
      `<div style="position:absolute;right:0;top:0;width:118px;height:204px;background:${c.color}">${weave(c.i, 0.2)}</div>${photo(photoUrl, c.tint, img(shamsa(c.i), 62))}<div style="position:absolute;right:34px;top:143px">${img(shamsa(c.i, "w"), 50)}</div>${logo("green", 14, 13, 158)}<div style="position:absolute;right:132px;left:10px;top:51px"><b style="font-size:${nameSize(name, 19)}px;line-height:1.4">${n}</b><div style="color:${c.color};font-weight:700">${esc(circleTitle(c.name))}</div></div><div style="position:absolute;left:8px;bottom:10px">${barcode(no, 194, 40)}</div>`,
      `background:#fff;color:${D}`
    );
  return shell(
    `${weave(c.i, 0.17)}<div style="position:absolute;right:-46px;top:60px;width:184px;height:184px;border-radius:50%;background:${c.color}"></div><div style="position:absolute;right:-42px;top:64px">${img(shamsa(c.i, "w"), 176)}</div>${logo("white", 14, 13, 158)}<div style="position:absolute;right:16px;top:11px;font-weight:700;border:1.5px solid #fff;border-radius:99px;padding:1px 11px">طالب</div><div style="position:absolute;left:14px;width:190px;top:52px"><b style="font-size:${nameSize(name, 21)}px;line-height:1.4">${n}</b><div>${esc(circleTitle(c.name))}</div></div><div style="position:absolute;left:14px;bottom:14px">${barcode(no, 182, 42)}</div>`,
    `background:${c.color};color:#fff`
  );
}
export const teacherCard = (name: string, c: CircleRef): Board =>
  shell(
    `${pattern(0.13, 60)}<div style="position:absolute;right:-42px;top:64px">${img("SH2", 176)}</div><b style="position:absolute;right:16px;top:11px;color:${GOLD};font-size:16px">معلّم</b>${logo("x", 14, 13, 158)}<div style="position:absolute;left:14px;width:190px;top:70px"><b style="font-size:${nameSize(name, 21)}px;line-height:1.4;color:${GOLD}">${esc(name)}</b><div style="font-size:13px">معلّم ${esc(circleTitle(c.name))}</div></div>`,
    `background:${D};color:${SAND}`
  );
export const cardBack = (c: CircleRef, phone: string): Board =>
  shell(
    `<div style="position:absolute;left:0;top:0;width:324px;height:46px;background:${c.color}">${weave(c.i, 0.2)}<b style="position:absolute;right:16px;top:9px;color:#fff;font-size:16px">البطاقة أمانة</b>${logo("white", 14, 11, 150)}</div><div style="position:absolute;right:16px;left:96px;top:58px">أحضرها كل يوم، ومرّرها عند دخولك لتسجيل الحضور وكسب نقاطك.</div><div style="position:absolute;left:14px;top:60px">${img(shamsa(c.i), 70)}</div><div style="position:absolute;right:16px;left:14px;bottom:14px;display:grid;gap:5px"><div style="background:#fff;border-radius:7px;padding:3px 10px">جوال ولي الأمر:</div><div style="background:#fff;border-radius:7px;padding:3px 10px">من وجدها فليتصل بالمجمع: <b dir="ltr">${esc(phone)}</b></div></div>`,
    `background:${c.tint};color:${D};line-height:1.7`
  );
export type CardFace = "photo" | "plain" | "back";
/** ثماني بطاقات في ورقة A4، بخط قص متقطع */
export function cardSheets(cards: CardData[], face: CardFace, phone: string): Board[] {
  const out: Board[] = [];
  for (let k = 0; k < cards.length; k += 8) {
    const L = cards.slice(k, k + 8);
    out.push(
      page(
        794,
        1123,
        "background:#fff",
        `<b style="position:absolute;right:53px;top:28px;font-size:20px;line-height:1.5">${esc(circleTitle(L[0].circle.name))}</b><div style="display:grid;grid-template-columns:repeat(2,324px);gap:36px 40px;justify-content:center;padding-top:92px">${L.map((c) => `<div style="outline:1px dashed #9AA79E;border-radius:12px">${(face === "back" ? cardBack(c.circle, phone) : studentCard(c, face === "photo")).html}</div>`).join("")}</div><span style="position:absolute;left:0;right:0;bottom:26px;text-align:center;font-size:13px">اطبع بالمقاس الحقيقي 100%، ثم قص على الخط.</span>`
      )
    );
  }
  return out;
}

/* ---------- الشهادات ---------- */
const sign = (l: string) => `<div style="border-top:2px solid ${D};padding-top:10px">${l}</div>`;
/** نص الشهادة يكتبه المدير، فيُهرَّب ثم تُحترم أسطره */
const lines = (s: string) => esc(s).replace(/\n/g, "<br>");
export const certificate = (o: { title: string; intro: string; name: string; body: string; date?: string }): Board =>
  page(
    1600,
    1131,
    `background:${D}`,
    `${pattern(1, 114)}<div style="position:absolute;left:56px;top:56px;width:1488px;height:1019px;background:${SAND};overflow:hidden">${img("ring", 1100, "position:absolute;left:-740px;top:60px;opacity:.08")}<div style="position:absolute;inset:22px;border:3px solid #B98B35"></div><div style="position:relative;display:flex;flex-direction:column;align-items:center;text-align:center;padding-top:52px">${logos("green", 250)}<b style="margin:10px 0 0;font-size:64px;line-height:1.4">${esc(o.title)}</b><p style="margin:18px 0 0;font-size:28px">${esc(o.intro)}</p><p style="margin:16px 0 0;font-size:${o.name.length > 32 ? 44 : 52}px;line-height:1.5;font-weight:700;color:#307036;border-bottom:3px solid #B98B35;padding:0 70px 6px">${esc(o.name)}</p><p style="margin:26px 0 0;font-size:28px;max-width:1080px">${lines(o.body)}</p></div><div style="position:absolute;left:110px;right:110px;bottom:74px;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:90px;text-align:center;font-size:22px">${sign("معلّم الحلقة")}${sign(o.date ? `التاريخ: ${esc(o.date)}` : "التاريخ")}${sign("مدير المجمع")}</div></div>`
  );
export const juzCertificate = (o: { name: string; circle: string; juz: string; grade: string }): Board =>
  page(
    1123,
    794,
    `background:${SAND}`,
    `<div style="position:absolute;right:0;top:0;width:300px;height:794px;background:${D};overflow:hidden">${pattern(0.5, 152)}<div style="position:absolute;left:40px;top:287px;width:220px;height:220px;border-radius:50%;background:${SAND};display:flex;align-items:center;justify-content:center">${img("primary-green", 200)}</div>${img("maknoon-sage", 150, "position:absolute;left:75px;top:560px", 116)}</div><div style="position:absolute;left:0;top:0;width:823px;height:794px;box-sizing:border-box;padding:74px 70px 0;font-size:21px;line-height:1.8"><svg viewBox="0 0 48 48" width="68" height="68" fill="none" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="display:block"><path d="M38 42H14A4 4 0 0 1 14 34H38V6H14A4 4 0 0 0 10 10V38" stroke="${D}"/><path d="M23 6H32V22L27.5 18L23 22Z" fill="#C48A2A"/></svg><b style="display:block;margin:12px 0 0;font-size:54px;line-height:1.4">شهادة إتمام جزء</b><p style="margin:16px 0 0">يشهد مجمع الطرباق القرآني بأن الطالب</p><p style="margin:6px 0 0;font-size:${o.name.length > 30 ? 33 : 40}px;font-weight:700;line-height:1.6;color:#307036;border-bottom:2.5px solid #B98B35">${esc(o.name)}</p><p style="margin:18px 0 0">من ${esc(circleTitle(o.circle))}، قد أتمّ حفظ الجزء ${esc(o.juz)}<br>واجتاز اختباره بتقدير ${esc(o.grade)}. بارك الله فيه ونفع به.</p><div style="display:flex;gap:60px;margin-top:82px;text-align:center;font-size:18px">${["معلم الحلقة", "مدير المجمع"].map((l) => `<div style="flex:1;border-top:2px solid ${D};padding-top:6px">${l}</div>`).join("")}</div></div>`
  );

/* ---------- الصدارة ---------- */
export interface Ranked {
  name: string;
  circle: CircleRef;
  points: number;
}
export const tvBoard = (L: Ranked[], sub: string): Board =>
  page(
    1920,
    1080,
    `background:${D};color:${SAND}`,
    `<div style="position:absolute;left:-190px;top:-120px;opacity:.1">${img("SH3", 1500)}</div><div style="position:absolute;right:80px;top:54px;left:80px;display:flex;align-items:center;justify-content:space-between"><div><b style="display:block;font-size:66px;line-height:1.3;color:${GOLD}">لوحة الصدارة</b><span style="font-size:26px">${esc(sub)}</span></div>${logosRow("sage", 440)}</div>
<div style="position:absolute;left:80px;bottom:0;width:900px;height:850px">${(
      [
        [1, 620, 280, 660, "#C3DAC6", D, 76, 145.6, 42, 34, 71],
        [0, 290, 320, 760, GOLD, D, 86, 166.4, 52, 43, 88],
        [2, 0, 280, 600, "#C98A5A", "#2A1708", 76, 145.6, 42, 34, 71],
      ] as const
    )
      .filter(([k]) => L[k])
      .map(
        ([k, x, w, h, c, t, y, s, a, b, z]) =>
          `<div style="position:absolute;left:${x}px;bottom:0;width:${w}px;height:${h}px;color:${t}">${archSvg(w, h, c)}<div style="position:absolute;left:0;right:0;top:${y}px;display:flex;flex-direction:column;align-items:center;text-align:center">${img(shamsa(L[k].circle.i), s)}<b style="font-size:${a}px;line-height:1.25;margin-top:10px;padding:0 8px;text-wrap:balance">${esc(L[k].name)}</b><span>حلقة ${esc(L[k].circle.short)}</span><b style="font-size:${b}px;line-height:1.4;margin-top:4px">${fm(L[k].points)}</b><span>نقطة</span></div><b style="position:absolute;left:0;right:0;bottom:6px;text-align:center;font-size:${z}px;line-height:1.2;opacity:.9">${k + 1}</b></div>`
      )
      .join("")}</div>
<div style="position:absolute;right:80px;top:232px;width:780px">${L.slice(3, 10)
      .map(
        (r, i) =>
          `<div style="display:flex;align-items:center;gap:20px;height:88px;border-bottom:2px solid #2B5D49;font-size:24px"><b style="width:44px;font-size:34px;color:${GOLD}">${i + 4}</b>${img(shamsa(r.circle.i, "w"), 62)}<div style="flex:1;line-height:1.35"><b style="font-size:${r.name.length > 28 ? 26 : 32}px">${esc(r.name)}</b><br><span style="font-size:19px">حلقة ${esc(r.circle.short)}</span></div><b style="width:130px;font-size:34px;text-align:left">${fm(r.points)}</b></div>`
      )
      .join("")}</div>${support(160, "right:80px;bottom:26px")}<div style="position:absolute;right:276px;bottom:96px;width:584px;display:flex;align-items:center;gap:16px;font-size:24px">${img("COIN", 58)}<span>كل حضور وكل تسميع يقرّبك خطوة.</span></div>`
  );

export function raceBoard(v: { circle: CircleRef; avg: number }[]): Board {
  const V = [...v].sort((a, b) => b.avg - a.avg).slice(0, 7);
  const mx = V[0]?.avg ?? 0;
  const mn = V[V.length - 1]?.avg ?? 0;
  return page(
    1920,
    1080,
    "background:#C3DAC6",
    `<div style="position:absolute;right:80px;left:80px;top:50px;display:flex;align-items:center;justify-content:space-between"><div><b style="display:block;font-size:62px;line-height:1.3">سباق الحلقات</b><span style="font-size:26px">بمتوسط نقاط الطالب، حتى تتساوى الحلقة الصغيرة والكبيرة</span></div>${logosRow("green", 440)}</div><div style="position:absolute;left:0;bottom:0;width:1920px;height:58px;background:${D}"></div>${support(160, "left:62px;bottom:74px")}<div style="position:absolute;left:80px;right:80px;bottom:58px;display:flex;justify-content:space-between;transform:scale(.885);transform-origin:100% 100%">${V.map(({ circle: c, avg }, k) => {
      const h = Math.round(492 + ((avg - mn) / (mx - mn || 1)) * 108);
      return `<div style="position:relative;width:222px;height:720px"><div style="position:absolute;bottom:0;left:0">${archSvg(222, h, c.color)}</div><div style="position:absolute;bottom:0;left:0;width:222px;height:${h - 150}px;overflow:hidden">${weave(c.i, 0.16, 86)}</div><div style="position:absolute;left:0;right:0;bottom:${h - 222}px;display:flex;justify-content:center">${img(shamsa(c.i, "w"), 138)}</div><div style="position:absolute;left:0;right:0;bottom:${h + 4}px;text-align:center"><b style="font-size:38px;line-height:1.3;${k ? "" : `color:${GOLD};background:${D};border-radius:99px;padding:2px 26px 6px`}">${k + 1}</b></div><div style="position:absolute;left:0;right:0;bottom:34px;text-align:center;color:#fff;line-height:1.4"><b style="font-size:31px">${esc(c.short)}</b><br><b style="font-size:54px;line-height:1.25">${fm(avg)}</b><br><span style="font-size:19px">نقطة لكل طالب</span></div></div>`;
    }).join("")}</div>`
  );
}

export const paperBoard = (L: Ranked[], sub: string, title = "أبطال الحلقات", foot = "الأسبوع القادم فرصة جديدة للجميع."): Board =>
  page(
    1123,
    1587,
    "background:#fff",
    `<div style="position:absolute;left:0;top:0;width:1123px;height:860px;background:#C3DAC6;overflow:hidden"><div style="position:absolute;left:60px;top:40px;opacity:.13">${img("SHg", 1000)}</div></div><div style="position:absolute;right:60px;left:60px;top:50px;display:flex;justify-content:space-between;align-items:flex-start"><div><b style="display:block;font-size:88px;line-height:1.25">${esc(title)}</b><div style="font-size:26px">${esc(sub)}</div></div>${logos("green", 180)}</div><div style="position:absolute;left:90px;right:90px;top:340px;height:520px;display:flex;align-items:flex-end;justify-content:space-between">${(
      [
        [1, 290, 420, "#fff"],
        [0, 320, 510, GOLD],
        [2, 290, 370, SAND],
      ] as const
    )
      .filter(([k]) => L[k])
      .map(
        ([k, w, h, c]) =>
          `<div style="position:relative;width:${w}px;height:${h}px">${archSvg(w, h, c)}<div style="position:absolute;left:0;right:0;top:64px;display:flex;justify-content:center">${img(shamsa(L[k].circle.i), 104)}</div><div style="position:absolute;left:10px;right:10px;top:170px;text-align:center"><b style="display:block;font-size:34px;line-height:1.2;text-wrap:balance">${esc(L[k].name)}</b><span style="display:block;margin-top:2px;font-size:24px;line-height:1.4">${fm(L[k].points)} نقطة</span></div><b style="position:absolute;left:0;right:0;bottom:0;text-align:center;font-size:62px;line-height:1.3">${k + 1}</b></div>`
      )
      .join("")}</div><div style="position:absolute;left:60px;right:60px;top:896px;border:3px solid ${D};border-radius:22px;overflow:hidden"><div style="display:grid;grid-template-columns:74px minmax(0,1fr) 270px 170px;background:${D};color:${SAND};height:56px;align-items:center;font-weight:700;font-size:22px;text-align:center"><span>م</span><span>الاسم</span><span>الحلقة</span><span>النقاط</span></div>${L.slice(3, 10)
      .map(
        (r, i) =>
          `<div style="display:grid;grid-template-columns:74px minmax(0,1fr) 270px 170px;align-items:center;height:66px;${i < 6 ? "border-bottom:2px solid #7E9C89;" : ""}background:${i % 2 ? "#F1F6EF" : "#fff"};font-size:25px"><b style="font-size:32px;text-align:center">${i + 4}</b>${[esc(r.name), esc(r.circle.short), fm(r.points)].map((x, j) => `<div style="border-right:2px solid #7E9C89;height:66px;line-height:66px;padding:0 20px;white-space:nowrap;overflow:hidden;${j ? "text-align:center" : "font-weight:700"}">${x}</div>`).join("")}</div>`
      )
      .join("")}</div><p style="position:absolute;left:0;right:0;bottom:26px;margin:0;text-align:center;font-size:22px">${esc(foot)}</p>${support(100, "left:60px;bottom:22px")}`
  );

/* ---------- لوحات أماكن الحلقات ---------- */
export const circlePlaque = (c: CircleRef): Board =>
  page(
    1123,
    794,
    `background:${c.color};color:#fff`,
    `${weave(c.i, 0.12, 170)}<div style="position:absolute;left:-150px;bottom:-190px;opacity:.22">${img(shamsa(c.i, "w"), 700)}</div><div style="position:absolute;right:70px;top:64px">${img(shamsa(c.i, "w"), 270)}</div><div style="position:absolute;right:74px;left:40px;top:370px;line-height:1.4"><span style="font-size:44px">حلقة</span><br><b style="font-size:${c.name.length > 24 ? 70 : 82}px">${esc(c.name)}</b></div><div style="position:absolute;right:76px;bottom:54px;font-size:36px">بعد صلاة العصر</div>${logos("x", 160, "position:absolute;left:56px;top:60px")}`
  );
