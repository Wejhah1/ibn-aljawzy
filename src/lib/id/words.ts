/** العدد مع معدوده: واحد، اثنان، من 3 إلى 10، وما بعدها */
export const count = (v: number, one: string, two: string, few: string, many: string) =>
  v === 1 ? one : v === 2 ? two : v % 100 > 2 && v % 100 < 11 ? `${v} ${few}` : `${v} ${many}`;

export const nStudents = (v: number) => (v === 0 ? "لا طلاب" : count(v, "طالب واحد", "طالبان", "طلاب", "طالبًا"));
/** مفعول به أو مجرور: «اخترت طالبين» */
export const nStudentsA = (v: number) => count(v, "طالبًا واحدًا", "طالبين", "طلاب", "طالبًا");
/** الرصيد كما يُكتب: 0 نقطة، 5 نقاط، 1,250 نقطة */
export const balance = (v: number) => `${fmt(v)} ${v % 100 >= 3 && v % 100 <= 10 ? "نقاط" : "نقطة"}`;
export const nPoints = (v: number) => count(Math.abs(v), "نقطة واحدة", "نقطتين", "نقاط", "نقطة");
export const nDays = (v: number) => count(v, "يوم واحد", "يومان", "أيام", "يومًا");
export const nDaysA = (v: number) => count(v, "يومًا واحدًا", "يومين", "أيام", "يومًا");
export const nJuz = (v: number) => count(v, "جزءًا واحدًا", "جزأين", "أجزاء", "جزءًا");
/** السالب يُعزل حتى لا تنقلب إشارته وسط النص العربي */
export const fmt = (v: number) => (v < 0 ? `\u2066${v.toLocaleString("en-US")}\u2069` : v.toLocaleString("en-US"));
export const firstName = (full: string) => {
  const p = full.trim().split(/\s+/);
  // «عبد الله» اسم واحد
  return p[0] === "عبد" && p[1] ? `${p[0]} ${p[1]}` : (p[0] ?? "");
};
/** الاسم الأول وأول حرف من الذي يليه: لخصوصية الطلاب في الصفحات العامة */
export const publicName = (full: string) => {
  const f = firstName(full);
  const rest = full.trim().slice(f.length).trim();
  return rest ? `${f} ${rest.replace(/^ال/, "")[0]}.` : f;
};
/** الاسم الأول والأخير، للقوائم الضيقة */
export const shortName = (full: string) => {
  const f = firstName(full);
  const last = full.trim().split(/\s+/).at(-1) ?? "";
  return f.includes(last) ? f : `${f} ${last}`;
};
