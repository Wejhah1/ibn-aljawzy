import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/types";
import { getDoc, listDocs } from "@/lib/docs";
import { getAttendance, getStudyDays, type Day } from "@/lib/days";
import { getCircles, getRoster, getSeason, type RosterStudent } from "@/lib/roster";
import { hijriFull, hijriShort, todayRiyadh } from "@/lib/date";
import { gradeOf, hifzScore, totalScore, type Exam, type ExamResult } from "@/lib/exam";
import { FAIL, rateOfScore, SCORE, type StudentExtra, type Tasmee } from "@/lib/tasmee";
import { nPages, PART_NAME, PARTS, rangeText, type Part } from "@/lib/plan";
import { getPlans } from "@/lib/plan-data";
import type { Pos } from "@/lib/id/mushaf";
import { circleRef, sortCircles, isMorning } from "@/lib/id/circles";
import { rangeEn, shortEn, weekdayEn } from "@/lib/id/english";
import { surahName } from "@/lib/id/surahs";
import { count, fmt, nDaysA, nStudents, shortName } from "@/lib/id/words";
import { allReport, circleReport, circleTasmeeReport, type AllReport, type CirclePart, type CircleRow, type CircleTasmeeRow, type DayMark } from "@/lib/id/report-boards";
import { examReport, monthReport, weekReport, type Heard1 } from "@/lib/id/student-boards";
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
  // تقرير المجمع لحلقات العصر، والصباحية لها تقريرها
  if (o.scope === "all") roster = roster.filter((s) => !isMorning(s.circle));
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
    const label = `${o.scope === "student" ? "نتيجة الاختبار" : "الاختبار الشهري"}، ${monthName(exam.date)}`;
    const base = { prev: null, next: null, title: label };
    if (o.scope === "student") {
      const s = roster[0];
      const r = res.get(s.id);
      if (!r) return null;
      const t = totalScore(r);
      return {
        ...base,
        board: examReport({
          name: s.name,
          circle: circleRef(s.circle),
          month: `شهر ${monthName(exam.date)}`,
          date: hijriFull(exam.date),
          total: t,
          grade: gradeOf(t),
          range: rangeText(r.from, r.to),
          en: isMorning(s.circle),
          rangeEn: rangeEn(r.from, r.to),
          parts: [["الحفظ", hifzScore(r.q), 50], ["التجويد", r.tajweed, 20], ["السلوك", r.behaviour, 15], ["المواظبة", r.attendance, 15]],
          q: r.q,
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

  const owe = (id: string) => plans.owe(id);
  /** ما سمّعه في أيام: أوجهه، ومعدل تقديره. ما لم يحفظه لا يُحسب مما سمّعه، فهو في التعويض. */
  const partOf = (L: Day[], id: string, k: Part): CirclePart => {
    const v = L.flatMap((d) => T.get(`${d.date}:${id}`) ?? []).filter((t) => t[k] !== null);
    return { pages: v.reduce((n, t) => n + (t[k] === FAIL ? 0 : ((k === "h" ? t.hx : t.mx)?.p ?? 0)), 0), rate: v.length ? rateOfScore(avg(v.map((t) => SCORE[t[k]!]))) : null };
  };

  if (o.scope === "student") {
    const s = roster[0];
    const M = days.map((d) => mark(d, s.id));
    const came = M.filter(attended).length;
    const known = M.filter(Boolean).length;
    const H = partOf(days, s.id, "h");
    const R = partOf(days, s.id, "m");
    const gained = points.get(s.id) ?? 0;
    const heardText = (p: CirclePart) => (p.pages ? nPages(p.pages) : p.rate === null ? "لم يسمّع" : "سمّع");
    const en = isMorning(s.circle);
    const numbers = (away: string): [string, string, string?][] => en ? [[known ? `${came}/${known}` : "—", away, "Attended"], [String(H.pages), "أوجه الحفظ", "New pages"], [String(R.pages), "أوجه المراجعة", "Revised"]] : [[known ? `${came} من ${known}` : "لم يُسجّل", away], [heardText(H), "الحفظ"], [heardText(R), "المراجعة"], [fmt(gained), week ? "نقاط الأسبوع" : "نقاط الشهر"]];
    const shared = { name: s.name, circle: circleRef(s.circle), owed: owe(s.id).h + owe(s.id).m || plans.saved(s.id) ? owe(s.id) : null, points: en ? null : s.points, en };
    if (week) {
      const heard = (d: Day, k: Part): Heard1 | null => {
        const t = T.get(`${d.date}:${s.id}`);
        const r = t?.[k] ?? null;
        if (r === null) return null;
        const x = k === "h" ? t?.hx : t?.mx;
        return { rate: r, pages: x ? x.p : null, plan: x?.n ?? null, range: x?.f && x.t ? rangeText(x.f, x.t) : "", rangeEn: x?.f && x.t ? rangeEn(x.f, x.t) : undefined };
      };
      const today = todayRiyadh();
      // بقية أيام الأسبوع الجاري تظهر، ليعرف الأهل ما بقي منه
      const all7 = all.filter((d) => weekStart(d.date) === weekStart(from));
      return {
        ...nav,
        board: weekReport({
          ...shared,
          period: p.label,
          numbers: numbers("أيام الحضور"),
          days: all7.map((d) => ({ name: dayName(d.date), date: hijriShort(d.date), en: `${weekdayEn(d.date).slice(0, 3)} ${shortEn(d.date)}`, mark: mark(d, s.id), coming: d.date > today, h: heard(d, "h"), m: heard(d, "m") })),
        }),
      };
    }
    const extra = await getDoc<StudentExtra>(db, "student_extra", s.id);
    const spots = (k: Part) => days.flatMap((d) => { const t = T.get(`${d.date}:${s.id}`); const x = k === "h" ? t?.hx : t?.mx; return x?.f && x.t && t![k] !== FAIL ? [[x.f, x.t] as [Pos, Pos]] : []; });
    const rates = Array<number>(SCORE.length).fill(0);
    for (const d of days) for (const r of [hOf(d, s.id), mOf(d, s.id)]) if (r !== null) rates[r]++;
    return {
      ...nav,
      board: monthReport({
        ...shared,
        period: p.label,
        juz: extra?.juz ?? null,
        attendancePct: M.some((m) => m && m !== "excused") ? rate(M) : null,
        days: calendarCells(days, (d) => mark(d, s.id)),
        daysNote: absenceNote(M),
        ...(en && { periodEn: `${shortEn(from)} – ${shortEn(to)}`, noteEn: absenceEn(M) }),
        numbers: numbers("أيام الحضور"),
        parts: PARTS.map((k) => {
          const L = spots(k);
          const x = k === "h" ? H : R;
          return { name: PART_NAME[k], ...x, rangeEn: L.length ? rangeEn(L[0][0], L.at(-1)![1]) : x.rate === null ? "Nothing recited" : undefined, range: L.length ? rangeText(L[0][0], L.at(-1)![1]) : x.rate === null ? (k === "h" ? "لم يسمّع حفظًا" : "لم يراجع") : days.some((d) => { const t = T.get(`${d.date}:${s.id}`); return k === "h" ? t?.hx : t?.mx; }) ? "لم يُتمّ شيئًا بعد" : "سُجّل تقديره دون المواضع" };
        }),
        weeks: weeks.map((w, i) => {
          const v = scores(w, s.id);
          return { name: `الأسبوع ${nth[i]}`, en: `Week ${i + 1}`, score: v.length ? avg(v) : null, pages: PARTS.reduce((n, k) => n + partOf(w, s.id, k).pages, 0) };
        }),
        rates,
      }),
    };
  }

  if (o.scope === "circle") {
    const L = roster
      .map((s) => ({ s, mean: avg(scores(days, s.id)), M: days.map((d) => mark(d, s.id)) }))
      .sort((a, b) => b.mean - a.mean || rate(b.M) - rate(a.M) || (points.get(b.s.id) ?? 0) - (points.get(a.s.id) ?? 0));
    const plain = isMorning(roster[0].circle);
    const whole = (id: string, k: Part) => {
      const L = days.flatMap((d) => { const t = T.get(`${d.date}:${id}`); const x = k === "h" ? t?.hx : t?.mx; return x?.f && x.t && t![k] !== FAIL ? [x] : []; });
      if (!plain || !L.length) return undefined;
      const [f, t] = [L[0].f!, L.at(-1)!.t!];
      return `${surahName(f[0])} ${f[1]} إلى ${f[0] === t[0] ? "" : `${surahName(t[0])} `}${t[1]}`;
    };
    const limit = week ? 2 : 3;
    const rows = L.map<CircleTasmeeRow>(({ s, mean, M }, i) => {
      const away = M.filter((m) => m === "absent").length;
      const { h, m } = owe(s.id);
      return {
        name: shortName(s.name),
        days: M,
        pct: M.some((x) => x && x !== "excused") ? `${rate(M)}%` : "",
        h: { ...partOf(days, s.id, "h"), at: whole(s.id, "h") },
        m: { ...partOf(days, s.id, "m"), at: whole(s.id, "m") },
        owed: h + m,
        points: fmt(points.get(s.id) ?? 0),
        state: away >= limit || (mean > 0 && mean < 70) ? "r" : i < 3 && (mean || rate(M)) >= 85 ? "g" : "o",
      };
    });
    const means = L.flatMap((x) => (x.mean ? [x.mean] : []));
    const pages = rows.reduce((n, r) => n + r.h.pages + r.m.pages, 0);
    return {
      ...nav,
      board: circleTasmeeReport({
        kind: `${week ? "تقرير الأسبوع" : "تقرير الشهر"}، ${p.label}`,
        circle: circleRef(roster[0].circle),
        teacher: teacher(roster[0].circleId),
        sub: nStudents(roster.length),
        numbers: [[`${rate(L.flatMap((x) => x.M))}%`, "الحضور"], [means.length ? String(avg(means)) : "لم يُسجّل", "معدل التسميع"], [fmt(pages), "مجموع الأوجه"], [String(owing), "عليهم تعويض"], ...(plain ? [] : ([[fmt([...points.values()].reduce((a, b) => a + b, 0)), "نقطة"]] as [string, string][]))],
        plain,
        rows,
        good: names(L.filter((_, i) => rows[i].state === "g").map((x) => x.s)) || "نكرّمهم في الأسبوع القادم بإذن الله",
        bad: names(L.filter((_, i) => rows[i].state === "r").map((x) => x.s)) || "لا أحد، والحمد لله",
        note: `${nStudents(roster.length)}، في ${nDaysA(days.length)}`,
      }),
    };
  }

  const pctOf = (L: RosterStudent[], D: Day[]) => rate(L.flatMap((s) => D.map((d) => mark(d, s.id))));
  const groups = byCircle(roster);
  const v = groups.map((g) => {
    const value = pctOf(g.students, days);
    const old = p.prevDays.length ? pctOf(g.students, p.prevDays) : null;
    const heard = g.students.flatMap((s) => scores(days, s.id));
    return { circle: g.ref, value, students: g.students.length, attendance: value, tasmee: heard.length ? avg(heard) : null, diff: old ? value - old : null };
  });
  const allScores = tas.flatMap((d) => [d.value.h, d.value.m]).flatMap((x) => (x === null ? [] : [SCORE[x]]));
  return {
    ...nav,
    title: `${week ? "تقرير الأسبوع" : "تقرير الشهر"}، ${p.label}`,
    board: allReport({
      title: "تقرير حلقات العصر",
      sub: `${week ? "الأسبوع " : ""}${p.label}`,
      numbers: [[String(roster.length), "طالبًا"], [allScores.length ? String(avg(allScores)) : "لم يُسجّل", "معدل التسميع"], [`${pctOf(roster, days)}%`, "حضور"], ...(owing ? ([[String(owing), "عليهم تعويض"]] as [string, string][]) : [])],
      question: "الحضور والتسميع في كل حلقة",
      prev: v.some((x) => x.diff !== null) ? (week ? "الأسبوع الماضي" : "الشهر الماضي") : null,
      unit: "%",
      v,
      cards: withTasmee(cards(v, "الأعلى حضورًا", "يحتاج متابعة الحضور", "%"), v),
    }),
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
/** الأعلى تسميعًا بعد الأعلى حضورًا */
function withTasmee(L: AllReport["cards"], v: AllReport["v"]): AllReport["cards"] {
  const best = v.filter((x) => x.tasmee != null).sort((a, b) => b.tasmee! - a.tasmee!)[0];
  if (!best) return L;
  return [...L.slice(0, 1), { bg: "#F6E7C4", circle: best.circle, title: "الأعلى تسميعًا", text: `${best.circle.short}، ${best.tasmee} من 100` }, ...L.slice(1)];
}
function absenceEn(M: DayMark[]) {
  const n = (k: DayMark) => M.filter((m) => m === k).length;
  if (!M.some(Boolean)) return "";
  return [n("absent") ? `Absent ${n("absent")}` : "", n("late") ? `Late ${n("late")}` : "", n("excused") ? `Excused ${n("excused")}` : ""].filter(Boolean).join(", ") || "Never absent";
}
function absenceNote(M: DayMark[]) {
  const a = M.filter((m) => m === "absent").length;
  const e = M.filter((m) => m === "excused").length;
  if (!M.some(Boolean)) return "";
  if (!a && !e) return "لم يغب يومًا واحدًا، ما شاء الله.";
  return [a ? `غاب ${nDaysA(a)}` : "لا غياب بلا عذر", e ? `استأذن ${nDaysA(e)}` : ""].filter(Boolean).join("، ") + ".";
}
