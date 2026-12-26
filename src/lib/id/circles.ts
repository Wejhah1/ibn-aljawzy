// ألوان الحلقات وشمساتها كما في الهوية. الربط بالاسم حتى لا نحتاج عمودًا جديدًا في قاعدة البيانات.
export interface CircleStyle {
  /** رقم الشمسة والزخرفة في public/id (‎-1 للحلقة التي ليس لها هوية بعد) */
  i: number;
  short: string;
  color: string;
  tint: string;
}

export const CIRCLES: CircleStyle[] = [
  { i: 0, short: "الشنقيطي", color: "#307036", tint: "#E1EFDD" },
  { i: 1, short: "ابن جبرين", color: "#0E6B6B", tint: "#D7EBE9" },
  { i: 2, short: "ابن باز", color: "#1173AE", tint: "#D8EAF5" },
  { i: 3, short: "ابن غديان", color: "#233A76", tint: "#D3E1F0" },
  { i: 4, short: "الألباني", color: "#6A4A86", tint: "#E8E0EF" },
  { i: 5, short: "ابن حميد", color: "#814D1F", tint: "#EFE2CF" },
  { i: 6, short: "ابن قعود", color: "#9A4A22", tint: "#F4E0D4" },
];

/**
 * الحلقة الصباحية: للجاليات، وقتها غير وقت العصر. تُعرف من اسمها كبقية الحلقات، فتنتقل معه بين المواسم.
 * لا نقاط فيها ولا صدارة، وتُعرض وحدها حتى لا تختلط أرقامها بحلقات العصر، وأوراق أهلها بلغتين.
 */
const MORNING: CircleStyle = { i: 7, short: "الصباحية", color: "#94620E", tint: "#FAEBCB" };
export const isMorning = (name?: string | null) => !!name?.includes("صباح");

const MATCH = ["شنقيطي", "جبرين", "باز", "غديان", "لباني", "حميد", "قعود"];

/** نمط الحلقة من اسمها، أو نمط المجمع العام إن لم تكن من السبع. */
export function circleStyle(name?: string | null): CircleStyle {
  if (isMorning(name)) return MORNING;
  const k = name ? MATCH.findIndex((m) => name.includes(m)) : -1;
  if (k >= 0) return CIRCLES[k];
  return { i: -1, short: shortCircle(name), color: "#12392B", tint: "#E3EDE2" };
}

/** «حلقة الشيخ محمد الشنقيطي» ← «الشيخ محمد الشنقيطي» */
export function fullCircle(name?: string | null) {
  return (name ?? "").replace(/^\s*(?:ال)?حلقة\s+/, "").trim();
}
/** «حلقة ابن باز»، و«الحلقة الصباحية» */
export const circleTitle = (name: string) => `${isMorning(name) ? "الحلقة" : "حلقة"} ${name}`;

function shortCircle(name?: string | null) {
  return fullCircle(name).replace(/^الشيخ\s+/, "") || "بلا حلقة";
}

/** ترتيب الحلقات بترتيب الهوية، وما سواها في الآخر. */
export function sortCircles<T extends { name: string }>(list: T[]): T[] {
  const rank = (n: string) => {
    const i = circleStyle(n).i;
    return i < 0 ? 99 : i;
  };
  return [...list].sort((a, b) => rank(a.name) - rank(b.name) || a.name.localeCompare(b.name, "ar"));
}

export const asset = (key: string) => `/id/${key}.svg`;
/** شمسة كاملة: c بلون الحلقة، w بيضاء */
export const shamsa = (i: number, tone: "c" | "w" = "c") => asset(i < 0 ? (tone === "w" ? "SH3" : "SHg") : `E${i}${tone}`);
/** شمسة صغيرة للقوائم */
export const shamsaSmall = (i: number, tone: "c" | "w" = "c") =>
  asset(i < 0 ? "SHg" : tone === "w" ? `MW${i}` : `M${i}c`);
export const tile = (i: number) => asset(i < 0 ? "pattern-sage" : `T${i}`);

/** كل ما تحتاجه البطاقات واللوحات عن الحلقة، من اسمها */
export const circleRef = (name?: string | null) => {
  const s = circleStyle(name);
  return { ...s, name: fullCircle(name) || "المجمع" };
};
