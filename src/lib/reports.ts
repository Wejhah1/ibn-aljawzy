import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/types";
import { getDoc, listDocs } from "@/lib/docs";
import { getAttendance, getStudyDays, type Day } from "@/lib/days";
import { getCircles, getRoster, getSeason, type RosterStudent } from "@/lib/roster";
import { hijriShort, todayRiyadh } from "@/lib/date";
import { hifzScore, totalScore, type Exam, type ExamResult } from "@/lib/exam";
import { FAIL, rateOfScore, RATES, SCORE, type StudentExtra, type Tasmee } from "@/lib/tasmee";
import { nPages, PART_NAME, PARTS, rangeText, type Part } from "@/lib/plan";
import { getPlans } from "@/lib/plan-data";
import type { Pos } from "@/lib/id/mushaf";
import { surahName } from "@/lib/id/surahs";
import { circleRef, sortCircles } from "@/lib/id/circles";
import { count, nDays, nDaysA, nStudents, shortName } from "@/lib/id/words";
import { allReport, circleReport, studentReport, type Recite, type AllReport, type CircleRow, type DayMark, type Point } from "@/lib/id/report-boards";
import type { Board } from "@/lib/id/boards";

type Db = SupabaseClient<Database>;
export type ReportKind = "week" | "month" | "exam";
export type ReportScope = "student" | "circle" | "all";
export interface Report {
  board: Board;
  title: string;
  /** تاريخ في الفترة السابقة أو التالية، للتنقل */
  prev: string | null;
  next: string | null;
}

const avg = (a: number[]) => (a.length ? Math.round(a.reduce((x, y) => x + y, 0) / a.length) : 0);
const at = (iso: string) => new Date(`${iso}T12:00:00Z`);
const weekStart = (iso: string) => {
  const d = at(iso);
  d.setUTCDate(d.getUTCDate() - d.getUTCDay());
  return d.toISOString().slice(0, 10);
};
const hijri = (iso: string, o: Intl.DateTimeFormatOptions) => at(iso).toLocaleDateString("ar-SA-u-ca-islamic-umalqura-nu-latn", { ...o, timeZone: "UTC" });
const monthKey = (iso: string) => hijri(iso, { month: "numeric", year: "numeric" });
const monthName = (iso: string) => hijri(iso, { month: "long" });
const dayName = (iso: string) => hijri(iso, { weekday: "long" });
const shown = (s: string | undefined): DayMark => (s === "present" || s === "late" || s === "excused" || s === "absent" ? s : null);
const attended = (m: DayMark) => m === "present" || m === "late";
/** المستأذن لا يُحسب عليه */
const rate = (L: DayMark[]) => {
  const n = L.filter((m) => m && m !== "excused").length;
  return n ? Math.round((L.filter(attended).length / n) * 100) : 0;
};

async function attendanceOf(db: Db, days: Day[], ids?: string[]) {
  const out = new Map<string, DayMark>();
  const date = new Map(days.map((d) => [d.id, d.date]));
  for (const a of await getAttendance(db, days, ids)) out.set(`${date.get(a.program_day_id)}:${a.student_id}`, shown(a.status));
  return out;
}
async function pointsOf(db: Db, season: string, ids: string[], from: string, to: string) {
  const sum = new Map<string, number>();
  const a = new Date(`${from}T00:00:00+03:00`);
  const b = new Date(`${to}T23:59:59+03:00`);
  const parts = Array.from({ length: Math.ceil(ids.length / 6) }, (_, k) => ids.slice(k * 6, k * 6 + 6));
  const got = await Promise.all(parts.map((p) => db.from("point_transactions").select("student_id, points, created_at").eq("season_id", season).in("student_id", p).gte("created_at", a.toISOString()).lte("created_at", b.toISOString())));
  for (const g of got)
    for (const t of g.data ?? []) {
      const w = new Date(t.created_at);
      if (w >= a && w <= b) sum.set(t.student_id, (sum.get(t.student_id) ?? 0) + t.points);
    }
  return sum;
}

function period(all: Day[], kind: ReportKind, when: string) {
  const key = kind === "month" ? monthKey : weekStart;
  const past = all.filter((d) => d.date <= todayRiyadh());
  const ref = [...past].reverse().find((d) => d.date <= when) ?? past[0];
  if (!ref) return null;
  const k = key(ref.date);
  const days = past.filter((d) => key(d.date) === k);
  const before = past.filter((d) => d.date < days[0].date);
  const after = past.filter((d) => d.date > days.at(-1)!.date);
  const prevKey = before.length ? key(before.at(-1)!.date) : null;
  const label = kind === "month" ? `شهر ${monthName(ref.date)}` : days.length > 1 ? `من ${hijriShort(days[0].date)} إلى ${hijriShort(days.at(-1)!.date)}` : hijriShort(days[0].date);
  // نقاط يومي الإجازة بعد آخر يوم دراسة من الفترة نفسها
  const d = at(days.at(-1)!.date);
  while (key(d.toISOString().slice(0, 10)) === k) d.setUTCDate(d.getUTCDate() + 1);
  d.setUTCDate(d.getUTCDate() - 1);
  return { days, end: d.toISOString().slice(0, 10), prevDays: before.filter((d) => key(d.date) === prevKey), label, prev: before.at(-1)?.date ?? null, next: after[0]?.date ?? null };
}
/** خانات التقويم من الأحد إلى الخميس، بمكان فارغ لما ليس يوم دراسة */
function calendarCells(days: Day[], mark: (d: Day) => DayMark): DayMark[] {
  if (!days.length) return [];
  const cells: DayMark[] = [];
  const by = new Map(days.map((d) => [d.date, d]));
  const last = days.at(-1)!.date;
  for (const d = at(weekStart(days[0].date)); d.toISOString().slice(0, 10) <= last || cells.length % 5; d.setUTCDate(d.getUTCDate() + 1)) {
    if (d.getUTCDay() > 4) continue;
    const x = by.get(d.toISOString().slice(0, 10));
    cells.push(x ? mark(x) : null);
  }
  return cells;
}
const weeksOf = (days: Day[]) => {
  const m = new Map<string, Day[]>();
  for (const d of days) m.set(weekStart(d.date), [...(m.get(weekStart(d.date)) ?? []), d]);
  return [...m.values()];
};
const nth = ["الأول", "الثاني", "الثالث", "الرابع", "الخامس", "السادس"];

export async function buildReport(db: Db, o: { scope: ReportScope; kind: ReportKind; id?: string; at?: string; onlyPublished?: boolean; season?: string }): Promise<Report | null> {
  const season = await getSeason(db, o.season);
  if (!season) return null;
  const all = await getStudyDays(db, season.id);
  const past = all.filter((d) => d.date <= todayRiyadh());
  let roster = await getRoster(db, season.id, o.scope === "circle" ? o.id : undefined, season.past);
  if (o.scope === "student") roster = roster.filter((s) => s.id === o.id);
  if (!roster.length || !past.length) return null;
  const ids = roster.map((s) => s.id);
  const circles = await getCircles(db, season.id);
  const teacher = (id: string | null) => circles.find((c) => c.id === id)?.teacher_name ?? null;

  /* ---------- الاختبار الشهري ---------- */
  if (o.kind === "exam") {
    const current = await getDoc<Exam>(db, "exam", "current");
    const exam = o.at ? ((await getDoc<Exam>(db, "exam", o.at)) ?? (current?.date === o.at ? current : null)) : current;
    // اختبار موسم آخر لا يُعرض على أنه اختبار هذا الموسم
    if (!exam || exam.date < season.start_date || exam.date > season.end_date || (o.onlyPublished && !exam.published)) return null;
    const docs = await listDocs<ExamResult>(db, "exam_result", { prefix: `${exam.date}:` });
    const res = new Map(docs.map((d) => [d.key.slice(11), d.value]));
    const upto = past.filter((d) => d.date <= exam.date).slice(-20);
    const att = await attendanceOf(db, upto, ids);
    const marks = (s: string) => upto.map((d) => att.get(`${d.date}:${s}`) ?? null);
    const label = `الاختبار الشهري، ${monthName(exam.date)}`;
    const base = { prev: null, next: null, title: label };
    if (o.scope === "student") {
      const s = roster[0];
      const r = res.get(s.id);
      if (!r) return null;
      const extra = await getDoc<StudentExtra>(db, "student_extra", s.id);
      const t = totalScore(r);
      const q = r.q.map(([a, b]) => Math.max(0, 10 - a - b * 0.5));
      const m = marks(s.id);
      return {
        ...base,
        board: studentReport({
          kind: label,
          name: s.name,
          circle: circleRef(s.circle),
          teacher: teacher(s.circleId),
          juz: extra?.juz ?? null,
          attendancePct: rate(m),
          pctLabel: "حضوره قبل الاختبار",
          title: `درجته ${t} من 100`,
          text: `اختُبر من ${surahName(r.from[0])} ${r.from[1]} إلى ${surahName(r.to[0])} ${r.to[1]}.`,
          bar: t,
          barsTitle: "درجاته في كل جانب",
          bars: ([["الحفظ", hifzScore(r.q), 50], ["التجويد", r.tajweed, 20], ["السلوك", r.behaviour, 15], ["المواظبة", r.attendance, 15]] as const).map(([n, v, x]) => [String(v), v / x, `${n} من ${x}`]),
          calTitle: `حضر ${nDaysA(m.filter(attended).length)} من ${m.filter(Boolean).length}`,
          days: calendarCells(upto, (d) => att.get(`${d.date}:${s.id}`) ?? null),
          calNote: absenceNote(m),
          lineTitle: "أسئلة الحفظ، كل سؤال من 10",
          line: q.map((v, i) => [String(v), `السؤال ${i + 1}`, v]),
          lo: Math.min(...q, 9),
          hi: 10,
          points: s.points,
          gained: 0,
          gainedLabel: "",
          summary: t >= 90 ? "درجة ممتازة، ما شاء الله. بارك الله فيه ونفع به." : t >= 75 ? "درجة طيبة. قليل من المراجعة كل يوم يرفعها في الاختبار القادم بإذن الله." : "يحتاج إلى مراجعة ما حفظ قبل أن يزيد. خمس دقائق كل يوم تصنع فرقًا كبيرًا.",
          note: `يوم الاختبار ${hijriShort(exam.date)}`,
        }),
      };
    }
    if (o.scope === "circle") {
      const done = roster.filter((s) => res.has(s.id)).sort((a, b) => totalScore(res.get(b.id)!) - totalScore(res.get(a.id)!));
      if (!done.length) return null;
      const no = roster.filter((s) => !res.has(s.id));
      const T = done.map((s) => totalScore(res.get(s.id)!));
      const ref = circleRef(roster[0].circle);
      const rows = done.map<CircleRow>((s, i) => {
        const r = res.get(s.id)!;
        return { name: shortName(s.name), spark: r.q.map(([a, b]) => Math.max(0, 1 - (a + b * 0.5) / 3)), bar: hifzScore(r.q) / 50, value: String(hifzScore(r.q)), days: marks(s.id), last: String(T[i]), state: T[i] < 75 ? "r" : i < 3 ? "g" : "o" };
      });
      return {
        ...base,
        board: circleReport({
          kind: label,
          circle: ref,
          teacher: teacher(roster[0].circleId),
          title: `متوسط الحلقة ${Math.round((T.reduce((a, b) => a + b, 0) / T.length) * 10) / 10} من 100`,
          text: `اختُبر ${done.length} من ${nStudents(roster.length)}`,
          numbers: [[`${rate(done.flatMap((s) => marks(s.id)))}%`, "الحضور"], [String(Math.max(...T)), "أعلى درجة"]],
          cols: ["الطالب", "الأسئلة", "الحفظ من 50", "الحضور", "الدرجة"],
          rows,
          good: names(done.filter((_, i) => rows[i].state === "g")),
          badTitle: no.length ? "لم يُختبروا" : "نتواصل مع أهله",
          bad: names(no.length ? no : done.filter((_, i) => rows[i].state === "r")) || "لا أحد، والحمد لله",
          note: `يوم الاختبار ${hijriShort(exam.date)}`,
        }),
      };
    }
    const groups = byCircle(roster);
    const v = groups.flatMap((g) => {
      const T = g.students.flatMap((s) => (res.has(s.id) ? [totalScore(res.get(s.id)!)] : []));
      return T.length ? [{ circle: g.ref, value: Math.round((T.reduce((a, b) => a + b, 0) / T.length) * 10) / 10, students: T.length, attendance: rate(g.students.flatMap((s) => marks(s.id))), diff: null, sum: T.reduce((a, b) => a + b, 0) }] : [];
    });
    if (!v.length) return null;
    const n = v.reduce((a, x) => a + x.students, 0);
    return {
      ...base,
      board: allReport({
        title: "نتائج الاختبار الشهري",
        sub: `${monthName(exam.date)}، ${count(v.length, "حلقة واحدة", "حلقتان", "حلقات", "حلقة")}`,
        numbers: [[String(n), "اختُبروا"], [String(Math.round((v.reduce((a, x) => a + x.sum, 0) / n) * 10) / 10), "متوسط الدرجات"], [`${rate(roster.flatMap((s) => marks(s.id)))}%`, "حضور"]],
        question: "كم متوسط الدرجة في كل حلقة؟",
        prev: null,
        unit: "",
        v,
        cards: cards(v, "الأعلى درجة", "يحتاج إلى مراجعة", " من 100"),
      }),
    };
  }

  /* ---------- الأسبوع والشهر ---------- */
  const p = period(all, o.kind, o.at && /^\d{4}-\d{2}-\d{2}$/.test(o.at) ? o.at : todayRiyadh());
  if (!p) return null;
  const { days } = p;
  const from = days[0].date;
  const to = days.at(-1)!.date;
  const week = o.kind === "week";
  const need = o.scope === "student" ? past : [...p.prevDays, ...days];
  const [att, tas, points, plans] = await Promise.all([
    attendanceOf(db, need, ids),
    listDocs<Tasmee>(db, "tasmee", { from, to, ...(o.scope === "student" ? { suffix: `:${roster[0].id}` } : {}) }),
    o.scope === "all" ? new Map<string, number>() : pointsOf(db, season.id, ids, from, p.end),
    getPlans(db, season, p.end, o.scope === "student" ? roster[0].id : undefined),
  ]);
  const owing = roster.filter((s) => plans.owe(s.id).h + plans.owe(s.id).m > 0).length;
  const T = new Map(tas.map((d) => [d.key, d.value]));
  const mark = (d: Day, s: string) => att.get(`${d.date}:${s}`) ?? null;
  const hOf = (d: Day, s: string) => T.get(`${d.date}:${s}`)?.h ?? null;
  const mOf = (d: Day, s: string) => T.get(`${d.date}:${s}`)?.m ?? null;
  const scores = (L: Day[], s: string) => L.flatMap((d) => [hOf(d, s), mOf(d, s)]).flatMap((x) => (x === null ? [] : [SCORE[x]]));
  const title = `${week ? "التقرير الأسبوعي" : "التقرير الشهري"}، ${p.label}`;
  const nav = { prev: p.prev, next: p.next, title };
  const weeks = weeksOf(days);

  if (o.scope === "student") {
    const s = roster[0];
    const extra = await getDoc<StudentExtra>(db, "student_extra", s.id);
    const M = days.map((d) => mark(d, s.id));
    const seasonMarks = past.map((d) => mark(d, s.id));
    const came = M.filter(attended).length;
    const known = M.filter(Boolean).length;
    const best = days.filter((d) => hOf(d, s.id) === 0).length;
    const heard = days.filter((d) => hOf(d, s.id) !== null).length;
    const line: Point[] = week
      ? days.flatMap((d) => {
          const v = mOf(d, s.id);
          return v === null ? [] : [[RATES[v], dayName(d.date), SCORE[v]] as Point];
        })
      : weeks.flatMap((w, i) => {
          const v = scores(w, s.id);
          return v.length ? [[String(avg(v)), nth[i], avg(v)] as Point] : [];
        });
    const mean = avg(scores(days, s.id));
    const recite = reciteOf(days, weeks, week, (d) => T.get(`${d.date}:${s.id}`), plans.owe(s.id));
    return {
      ...nav,
      board: studentReport({
        kind: title,
        name: s.name,
        circle: circleRef(s.circle),
        teacher: teacher(s.circleId),
        juz: extra?.juz ?? null,
        attendancePct: rate(seasonMarks),
        title: known ? `حضر ${nDaysA(came)} من ${known}` : "لم يُسجَّل حضور بعد",
        text: heard ? (best ? `أخذ «ممتاز» في الحفظ ${count(best, "مرة واحدة", "مرتين", "مرات", "مرة")}.` : `سمّع حفظه ${count(heard, "مرة واحدة", "مرتين", "مرات", "مرة")}.`) : "لم يُسجَّل تسميع في هذه الفترة.",
        bar: known ? (came / known) * 100 : 0,
        barsTitle: week ? "حفظه كل يوم" : "كم مرة أخذ «ممتاز» في كل أسبوع؟",
        bars: week
          ? days.map((d) => {
              const h = hOf(d, s.id);
              const m = mark(d, s.id);
              return [h !== null ? RATES[h] : m === "absent" ? "غائب" : m === "excused" ? "مستأذن" : "لم يسمّع", h === null ? 0 : (SCORE[h] - 40) / 60, dayName(d.date)];
            })
          : weeks.map((w, i) => {
              const n = w.filter((d) => hOf(d, s.id) === 0).length;
              return [String(n), n / 5, `الأسبوع ${nth[i]}`];
            }),
        recite,
        calTitle: `${week ? "حضوره هذا الأسبوع" : "حضوره هذا الشهر"}${recite && known ? `، ${came} من ${known}` : ""}`,
        days: calendarCells(days, (d) => mark(d, s.id)),
        calNote: absenceNote(M),
        lineTitle: week ? "مراجعته كل يوم" : mean ? `معدله في التسميع ${mean} من 100` : "معدله في التسميع",
        line,
        lo: week ? 60 : Math.min(60, ...line.map((x) => x[2])),
        hi: 100,
        points: s.points,
        gained: points.get(s.id) ?? 0,
        gainedLabel: week ? "هذا الأسبوع" : "هذا الشهر",
        summary: summary(M, days.map((d) => hOf(d, s.id)), week),
        note: p.label,
      }),
    };
  }

  if (o.scope === "circle") {
    // نعرض معدل التسميع إذا سُمّع لنصف الحلقة على الأقل، وإلا فالحضور أصدق
    const rated = new Set(tas.map((d) => d.key.slice(11)).filter((x) => ids.includes(x))).size * 2 >= roster.length;
    const L = roster
      .map((s) => ({ s, mean: avg(scores(days, s.id)), M: days.map((d) => mark(d, s.id)) }))
      .sort((a, b) => b.mean - a.mean || rate(b.M) - rate(a.M) || (points.get(b.s.id) ?? 0) - (points.get(a.s.id) ?? 0));
    const limit = week ? 2 : 3;
    const rows = L.map<CircleRow>(({ s, mean, M }, i) => {
      const away = M.filter((m) => m === "absent").length;
      const spark = week ? days.map((d) => [d]) : weeks;
      return {
        name: shortName(s.name),
        spark: spark.map((w) => (rated ? avg(scores(w, s.id)) / 100 : rate(w.map((d) => mark(d, s.id))) / 100)),
        bar: (rated ? mean : rate(M)) / 100,
        value: rated ? (mean ? String(mean) : "") : `${rate(M)}%`,
        days: M,
        last: String(points.get(s.id) ?? 0),
        state: away >= limit || (mean > 0 && mean < 70) ? "r" : i < 3 && (mean || rate(M)) >= 85 ? "g" : "o",
      };
    });
    const means = L.flatMap((x) => (x.mean ? [x.mean] : []));
    const pct = rate(L.flatMap((x) => x.M));
    return {
      ...nav,
      board: circleReport({
        kind: `${week ? "تقرير الأسبوع" : "تقرير الشهر"}، ${p.label}`,
        circle: circleRef(roster[0].circle),
        teacher: teacher(roster[0].circleId),
        title: rated ? `معدل التسميع ${avg(means)} من 100` : `نسبة الحضور ${pct}%`,
        text: `${nStudents(roster.length)}، في ${nDaysA(days.length)}`,
        numbers: [[`${pct}%`, "الحضور"], [String([...points.values()].reduce((a, b) => a + b, 0)), "نقطة"], ...(owing ? ([[String(owing), "عليهم تعويض"]] as [string, string][]) : [])],
        cols: ["الطالب", week ? "كل يوم" : "كل أسبوع", rated ? "معدل التسميع" : "نسبة الحضور", "الحضور", "النقاط"],
        rows,
        good: names(L.filter((_, i) => rows[i].state === "g").map((x) => x.s)) || "نكرّمهم في الأسبوع القادم بإذن الله",
        badTitle: "نتواصل مع أهلهم",
        bad: names(L.filter((_, i) => rows[i].state === "r").map((x) => x.s)) || "لا أحد، والحمد لله",
        note: p.label,
      }),
    };
  }

  const pctOf = (L: RosterStudent[], D: Day[]) => rate(L.flatMap((s) => D.map((d) => mark(d, s.id))));
  const groups = byCircle(roster);
  const v = groups.map((g) => {
    const value = pctOf(g.students, days);
    const old = p.prevDays.length ? pctOf(g.students, p.prevDays) : null;
    const heard = g.students.flatMap((s) => scores(days, s.id));
    return { circle: g.ref, value, students: g.students.length, attendance: value, tasmee: heard.length ? avg(heard) : undefined, diff: old ? value - old : null };
  });
  const allScores = tas.flatMap((d) => [d.value.h, d.value.m]).flatMap((x) => (x === null ? [] : [SCORE[x]]));
  return {
    ...nav,
    title: `${week ? "تقرير الأسبوع" : "تقرير الشهر"}، ${p.label}`,
    board: allReport({
      title: "تقرير حلقات العصر",
      sub: `${week ? "الأسبوع " : ""}${p.label}`,
      numbers: [[String(roster.length), "طالبًا"], allScores.length ? [String(avg(allScores)), "معدل التسميع"] : [String(v.length), "حلقات"], [`${pctOf(roster, days)}%`, "حضور"], ...(owing ? ([[String(owing), "عليهم تعويض"]] as [string, string][]) : [])],
      question: "كم نسبة الحضور في كل حلقة؟",
      prev: v.some((x) => x.diff !== null) ? (week ? "الأسبوع الماضي" : "الشهر الماضي") : null,
      unit: "%",
      v,
      cards: cards(v, "الأعلى حضورًا", "يحتاج متابعة الحضور", "%"),
    }),
  };
}

/** ما سمّعه في الفترة. لا شيء للسجلات القديمة التي فيها التقدير وحده. */
function reciteOf(days: Day[], weeks: Day[][], week: boolean, of: (d: Day) => Tasmee | undefined, owed: { h: number; m: number }): Recite | undefined {
  const x = (d: Day, k: Part) => (k === "h" ? of(d)?.hx : of(d)?.mx);
  const r = (d: Day, k: Part) => of(d)?.[k] ?? null;
  // من غاب ولم يسمّع شيئًا يبقى تعويضه ظاهرًا لأهله
  if (!(owed.h + owed.m) && !days.some((d) => PARTS.some((k) => x(d, k)))) return undefined;
  const mean = (L: Day[], k: Part) => {
    const v = L.flatMap((d) => (r(d, k) === null ? [] : [SCORE[r(d, k)!]]));
    return v.length ? rateOfScore(avg(v)) : null;
  };
  const parts = PARTS.map((k) => {
    // ما لم يحفظه لا يُحسب مما سمّعه، فهو في التعويض
    const done = days.filter((d) => x(d, k) && r(d, k) !== FAIL);
    const spots = done.flatMap((d) => (x(d, k)!.f && x(d, k)!.t ? [[x(d, k)!.f!, x(d, k)!.t!] as [Pos, Pos]] : []));
    const heard = days.some((d) => r(d, k) !== null);
    return { name: PART_NAME[k], pages: done.reduce((n, d) => n + x(d, k)!.p, 0), rate: mean(days, k), range: spots.length ? rangeText(spots[0][0], spots.at(-1)![1]) : heard ? "لم يُتمّ شيئًا بعد" : k === "h" ? "لم يسمّع حفظًا" : "لم يراجع" };
  });
  const total = parts[0].pages + parts[1].pages;
  return {
    title: total ? `سمّع ${nPages(total).replace(/^وجهان/, "وجهين").replace(/^وجه(?= |$)/, "وجهًا")} ${week ? "هذا الأسبوع" : "هذا الشهر"}` : `لم يسمّع ${week ? "هذا الأسبوع" : "هذا الشهر"}`,
    parts,
    cols: week ? days.map((d) => dayName(d.date)) : weeks.map((_, i) => nth[i]),
    rates: PARTS.map((k) => (week ? days.map((d) => r(d, k)) : weeks.map((w) => mean(w, k)))),
    owed,
  };
}

const names = (L: RosterStudent[]) => L.slice(0, 8).map((s) => shortName(s.name)).join("، ") + (L.length > 8 ? ` و${L.length - 8} غيرهم` : "");
function byCircle(roster: RosterStudent[]) {
  const m = new Map<string, { name: string; students: RosterStudent[] }>();
  for (const s of roster) {
    if (!s.circleId || !s.circle) continue;
    const g = m.get(s.circleId) ?? { name: s.circle, students: [] };
    g.students.push(s);
    m.set(s.circleId, g);
  }
  return sortCircles([...m.values()]).map((g) => ({ ...g, ref: circleRef(g.name) }));
}
function cards(v: AllReport["v"], top: string, low: string, unit: string): AllReport["cards"] {
  const L = [...v].sort((a, b) => b.value - a.value);
  if (L.length < 2) return [];
  const up = [...v].filter((x) => (x.diff ?? 0) > 0).sort((a, b) => b.diff! - a.diff!)[0];
  const last = L.at(-1)!;
  return [
    { bg: "#E1EFDD", circle: L[0].circle, title: top, text: `${L[0].circle.short}، ${L[0].value}${unit}` },
    ...(up ? [{ bg: "#E8E0EF", circle: up.circle, title: "الأكثر تقدمًا", text: `${up.circle.short}، زاد ${up.diff}` }] : []),
    { bg: "#F8E3DD", circle: last.circle, title: low, text: `${last.circle.short}، ${last.value}${unit}` },
  ];
}
function absenceNote(M: DayMark[]) {
  const a = M.filter((m) => m === "absent").length;
  const e = M.filter((m) => m === "excused").length;
  if (!M.some(Boolean)) return "";
  if (!a && !e) return "لم يغب يومًا واحدًا، ما شاء الله.";
  return [a ? `غاب ${nDaysA(a)}` : "لا غياب بلا عذر", e ? `استأذن ${nDaysA(e)}` : ""].filter(Boolean).join("، ") + ".";
}
function summary(M: DayMark[], H: (number | null)[], week: boolean) {
  const when = week ? "هذا الأسبوع" : "هذا الشهر";
  const a = M.filter((m) => m === "absent").length;
  const late = M.filter((m) => m === "late").length;
  const best = H.filter((h) => h === 0).length;
  const redo = H.filter((h) => h === FAIL).length;
  const out: string[] = [];
  if (!M.some(Boolean)) return `لم يُسجَّل له شيء ${when}.`;
  out.push(a ? `فاته ${nDays(a)} بلا عذر ${when}.` : `انتظم في الحضور ${when}، ما شاء الله.`);
  if (late) out.push(`تأخر ${count(late, "مرة واحدة", "مرتين", "مرات", "مرة")}.`);
  if (best) out.push(`${best > 1 && best * 2 >= H.filter((h) => h !== null).length ? "حفظه متقن، فقد أخذ" : "أخذ"} «ممتاز» في الحفظ ${count(best, "مرة", "مرتين", "مرات", "مرة")}.`);
  if (redo) out.push(`لم يحفظ درسه ${count(redo, "مرة", "مرتين", "مرات", "مرة")}، ويحتاج إلى عناية أكثر.`);
  return out.join(" ");
}
