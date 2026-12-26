import { isMorning } from "./circles";
import type { Pos } from "./mushaf";

/** ما يلزم من الإنجليزية لأهل طلاب الحلقة الصباحية */
const SURAHS_EN =
  "Al-Fatihah,Al-Baqarah,Ali 'Imran,An-Nisa,Al-Ma'idah,Al-An'am,Al-A'raf,Al-Anfal,At-Tawbah,Yunus,Hud,Yusuf,Ar-Ra'd,Ibrahim,Al-Hijr,An-Nahl,Al-Isra,Al-Kahf,Maryam,Ta-Ha,Al-Anbiya,Al-Hajj,Al-Mu'minun,An-Nur,Al-Furqan,Ash-Shu'ara,An-Naml,Al-Qasas,Al-'Ankabut,Ar-Rum,Luqman,As-Sajdah,Al-Ahzab,Saba,Fatir,Ya-Sin,As-Saffat,Sad,Az-Zumar,Ghafir,Fussilat,Ash-Shura,Az-Zukhruf,Ad-Dukhan,Al-Jathiyah,Al-Ahqaf,Muhammad,Al-Fath,Al-Hujurat,Qaf,Adh-Dhariyat,At-Tur,An-Najm,Al-Qamar,Ar-Rahman,Al-Waqi'ah,Al-Hadid,Al-Mujadilah,Al-Hashr,Al-Mumtahanah,As-Saff,Al-Jumu'ah,Al-Munafiqun,At-Taghabun,At-Talaq,At-Tahrim,Al-Mulk,Al-Qalam,Al-Haqqah,Al-Ma'arij,Nuh,Al-Jinn,Al-Muzzammil,Al-Muddaththir,Al-Qiyamah,Al-Insan,Al-Mursalat,An-Naba,An-Nazi'at,'Abasa,At-Takwir,Al-Infitar,Al-Mutaffifin,Al-Inshiqaq,Al-Buruj,At-Tariq,Al-A'la,Al-Ghashiyah,Al-Fajr,Al-Balad,Ash-Shams,Al-Layl,Ad-Duha,Ash-Sharh,At-Tin,Al-'Alaq,Al-Qadr,Al-Bayyinah,Az-Zalzalah,Al-'Adiyat,Al-Qari'ah,At-Takathur,Al-'Asr,Al-Humazah,Al-Fil,Quraysh,Al-Ma'un,Al-Kawthar,Al-Kafirun,An-Nasr,Al-Masad,Al-Ikhlas,Al-Falaq,An-Nas".split(
    ","
  );
export const RATES_EN = ["Excellent", "Very good", "Good", "Fair", "Weak", "Not learned"] as const;
export const STATUS_EN = { present: "Present", late: "Late", excused: "Excused", absent: "Absent" } as const;

const surah = (n: number) => SURAHS_EN[Math.min(114, Math.max(1, n)) - 1];
export const rangeEn = (f: Pos, t: Pos) => (f[0] === t[0] ? `${surah(f[0])} ${f[1] === t[1] ? f[1] : `${f[1]}–${t[1]}`}` : `${surah(f[0])} ${f[1]} – ${surah(t[0])} ${t[1]}`);
/** ½ page، 1 page، 2½ pages */
export function pagesEn(v: number) {
  const n = Math.floor(v);
  return `${n || ""}${v > n ? "½" : n ? "" : "0"} ${v > 0 && v <= 1 ? "page" : "pages"}`;
}
export const owedEn = (h: number, m: number) => [h ? `${pagesEn(h)} of new lesson` : "", m ? `${pagesEn(m)} of revision` : ""].filter(Boolean).join(" and ");

const at = (d: string) => new Date(`${d}T12:00:00Z`);
const day = (d: string, o: Intl.DateTimeFormatOptions) => at(d).toLocaleDateString("en-GB", { timeZone: "UTC", ...o });
export const weekdayEn = (d: string) => day(d, { weekday: "long" });
export const shortEn = (d: string) => day(d, { day: "numeric", month: "short" });
/** Sunday 27 December */
export const dateEn = (d: string) => `${weekdayEn(d)} ${day(d, { day: "numeric", month: "long" })}`;

/** رسالة الحضور لأهل الحلقة الصباحية بالعربية ثم الإنجليزية، ولغيرهم كما هي */
export const bothLanguages = (circle: string | null | undefined, what: "absent" | "late", name: string, date: string, arabic: string) =>
  isMorning(circle)
    ? `${arabic}\n\nAssalamu alaikum. ${name} was ${what} at the morning Quran class on ${dateEn(date)}. ${what === "absent" ? "Please tell us the reason, and help him attend." : "Please help him arrive on time."}\nJazakum Allahu khairan.`
    : arabic;
export const makeupBoth = (circle: string | null | undefined, name: string, h: number, m: number, arabic: string) =>
  isMorning(circle) ? `${arabic}\n\nAssalamu alaikum. ${name} has Quran pages to make up: ${owedEn(h, m)}. Please help him prepare them at home.\nJazakum Allahu khairan.` : arabic;
