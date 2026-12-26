"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { circleStyle, fullCircle, circleTitle, isMorning } from "@/lib/id/circles";
import { count, firstName, nPoints, nStudents, shortName } from "@/lib/id/words";
import { FAIL, RATES } from "@/lib/tasmee";
import { effect, nPages, PARTS, rangeText, type Heard, type Part, type PartIn, type Plan } from "@/lib/plan";
import { RatePart, type Start } from "./rate-part";
import { hifzScore, totalScore, type ExamResult } from "@/lib/exam";
import { tasmeePoints, type PointRules } from "@/lib/points";
import { SURAHS } from "@/lib/id/surahs";
import { Arch, Art, circleVars, Head, Icon, Pattern, Shamsa, STATUS } from "@/components/id/ui";
import { bulkMarkPresentAction, setAttendanceAction } from "../admin/(protected)/attendance/actions";
import { endDayAction, lastExamRangeAction, rateAction, saveExamAction, type DayEnd, type EndResult } from "./actions";

type Att = "present" | "late" | "absent" | "excused";
interface Student {
  id: string;
  name: string;
  status: Att | null;
  leave: boolean;
  rate: { h: number | null; m: number | null; hx?: Heard; mx?: Heard } | null;
  plan: Plan;
  /** تعويضه قبل تسميع هذا اليوم */
  owe: Record<Part, number>;
  start: Record<Part, Start>;
  exam: ExamResult | null;
  /** المواظبة من 15 كما في سجل الحضور */
  mwz: number;
  /** فارغة لمن لا جوال لأهله */
  message: string;
}
type View = "home" | "att" | "tas" | "rate" | "saved" | "end" | "wait" | "fin" | "tests" | "t" | "tres";
const PARENT: Partial<Record<View, View>> = { att: "home", tas: "home", rate: "tas", saved: "tas", end: "home", wait: "end", fin: "home", tests: "home", t: "tests", tres: "tests" };
type Draft = Omit<ExamResult, "by" | "at">;
const WAIT = 10;
const absents = (v: number) => count(v, "رسالة غياب", "رسالتا غياب", "رسائل غياب", "رسالة غياب");

export function TeacherApp({
  circle,
  day,
  students: initial,
  ended: initialEnd,
  exam,
  rules,
  send,
  back,
  exit,
}: {
  circle: { id: string; name: string; teacher: string | null };
  day: { id: string; date: string; label: string; past: boolean };
  students: Student[];
  ended: DayEnd | null;
  exam: { over: boolean } | null;
  rules: PointRules;
  send: "auto" | "manual" | "trial";
  back: string | null;
  exit: ReactNode;
}) {
  const style = circleStyle(circle.name);
  const router = useRouter();
  const [S, setS] = useState(initial);
  const [view, setView] = useState<View>("home");
  const [cur, setCur] = useState<string | null>(null);
  const [step, setStep] = useState(0);
  const [picked, setPicked] = useState<Partial<Record<Part, PartIn | null>>>({});
  const [draft, setDraft] = useState<Draft | null>(null);
  const [ended, setEnded] = useState(initialEnd);
  const [result, setResult] = useState<EndResult | null>(null);
  const [left, setLeft] = useState(WAIT);
  const [busy, setBusy] = useState(false);
  const [sentLinks, setSentLinks] = useState<Set<string>>(new Set());
  const main = useRef<HTMLDivElement>(null);

  const first = firstName;
  const x = S.find((s) => s.id === cur) ?? S[0];
  const patch = (id: string, p: Partial<Student>) => setS((L) => L.map((s) => (s.id === id ? { ...s, ...p } : s)));

  /* ---------- التنقل: زر الرجوع في الجوال يرجع خطوة داخل الشاشة ---------- */
  const go = useCallback((v: View) => {
    setView((from) => {
      if (from === "home" && v !== "home") window.history.pushState({ teacher: true }, "");
      return v;
    });
    window.scrollTo(0, 0);
  }, []);
  const up = useCallback(() => {
    if (view === "rate" && step > 0) return setStep(step - 1);
    if (view === "t" && step > 0) return setStep(step - 1);
    if (view === "wait") setLeft(WAIT);
    go(PARENT[view] ?? "home");
  }, [view, step, go]);
  useEffect(() => {
    const pop = () => {
      if (view === "home") return;
      up();
      if (PARENT[view] !== "home" || (view === "rate" && step)) window.history.pushState({ teacher: true }, "");
    };
    window.addEventListener("popstate", pop);
    return () => window.removeEventListener("popstate", pop);
  }, [view, step, up]);
  useEffect(() => {
    main.current?.querySelector<HTMLElement>("h2[tabindex],h1")?.focus({ preventScroll: true });
  }, [view, step]);
  // الجوال يعود من النوم: نجلب ما سجّله غيره
  useEffect(() => {
    let at = 0;
    const f = () => {
      if (document.visibilityState === "hidden") at = Date.now();
      else if (at && Date.now() - at > 60000 && view === "home") router.refresh();
    };
    document.addEventListener("visibilitychange", f);
    return () => document.removeEventListener("visibilitychange", f);
  }, [router, view]);
  const [seen, setSeen] = useState(initial);
  if (seen !== initial && view === "home") {
    setSeen(initial);
    setS(initial);
    setEnded(initialEnd);
  }

  /* ---------- التحضير ---------- */
  const mark = async (s: Student, status: Att) => {
    if (s.status === status) return;
    patch(s.id, { status });
    const res = await setAttendanceAction(s.id, day.id, status).catch(() => ({ error: "network" }));
    if (res.error) {
      patch(s.id, { status: s.status });
      toast.error(`لم يُحفظ حضور ${first(s.name)}، جرّب مرة أخرى`);
    }
  };
  const none = S.filter((s) => !s.status);
  const markRest = async () => {
    // من استأذن عنه والده يُسجّل مستأذنًا، والباقون حاضرون
    const away = none.filter((s) => s.leave);
    const rest = none.filter((s) => !s.leave).map((s) => s.id);
    const before = S;
    setS((L) => L.map((s) => (s.status ? s : { ...s, status: s.leave ? "excused" : "present" })));
    setBusy(true);
    const [a, ...b] = await Promise.all([
      rest.length ? bulkMarkPresentAction(rest, day.id).catch(() => ({ failed: rest })) : { failed: [] as string[] },
      ...away.map((s) => setAttendanceAction(s.id, day.id, "excused").then((r) => (r.error ? s.id : null)).catch(() => s.id)),
    ]);
    setBusy(false);
    const bad = new Set([...a.failed, ...b.filter((v): v is string => !!v)]);
    if (bad.size) {
      setS((L) => L.map((s) => (bad.has(s.id) ? before.find((o) => o.id === s.id)! : s)));
      toast.error(`لم يُحفظ ${nStudents(bad.size)}، جرّب مرة أخرى`);
    }
  };

  /* ---------- التسميع ---------- */
  const here = S.filter((s) => s.status !== "absent" && s.status !== "excused");
  const rated = here.filter((s) => s.rate).length;
  const openRate = (id: string) => {
    setCur(id);
    setStep(0);
    setPicked({});
    go("rate");
  };
  // من منهجه بلا مراجعة لا يُسأل عنها، إلا أن يكون عليه تعويض
  const asked = PARTS.filter((k) => x && (x.plan[k] !== 0 || x.owe[k] > 0));
  const parts: readonly Part[] = asked.length ? asked : PARTS;
  const after = (k: Part) => {
    const r = x.rate?.[k];
    const e = k === "h" ? x.rate?.hx : x.rate?.mx;
    return r == null || !e ? x.owe[k] : Math.max(0, x.owe[k] + effect(x.plan[k], r, e.p));
  };
  const answer = (k: Part, v: PartIn | null) => {
    const all = { ...picked, [k]: v };
    setPicked(all);
    if (step + 1 < parts.length) {
      setStep(step + 1);
      window.scrollTo(0, 0);
    } else void saveRate(all.h ?? null, all.m ?? null);
  };
  const saveRate = async (hv: PartIn | null, mv: PartIn | null) => {
    if (hv === null && mv === null) {
      go("tas");
      return void toast("لم يُحفظ شيء، فلم تختر حفظًا ولا مراجعة");
    }
    const old = x.rate;
    const heard = (k: Part, v: PartIn | null) => (v ? { p: v.p, n: x.plan[k], o: x.owe[k], f: v.f, t: v.t } : undefined);
    patch(x.id, { rate: { h: hv?.r ?? null, m: mv?.r ?? null, hx: heard("h", hv), mx: heard("m", mv) } });
    go("saved");
    const res = await rateAction(day.date, x.id, hv, mv).catch(() => ({ error: "network" }));
    if (res.error) {
      patch(x.id, { rate: old });
      toast.error(`لم يُحفظ تقييم ${first(x.name)}، قيّمه مرة أخرى`);
    }
  };
  const undoRate = async () => {
    const old = x.rate;
    patch(x.id, { rate: null });
    go("tas");
    const res = await rateAction(day.date, x.id, null, null).catch(() => ({ error: "network" }));
    if (res.error) {
      patch(x.id, { rate: old });
      toast.error("تعذّر التراجع، جرّب مرة أخرى");
    } else toast(`أزلنا تقييم ${first(x.name)}`);
  };

  /* ---------- الاختبار ---------- */
  const draftKey = (id: string) => `exam:${day.date}:${id}`;
  const openExam = async (s: Student) => {
    setCur(s.id);
    setStep(0);
    if (exam?.over) {
      if (s.exam) go("tres");
      return;
    }
    const kept = (() => {
      try {
        return JSON.parse(localStorage.getItem(draftKey(s.id)) ?? "null") as Draft | null;
      } catch {
        return null;
      }
    })();
    const fresh: Draft = { from: [78, 1], to: [114, 6], q: [[0, 0], [0, 0], [0, 0], [0, 0], [0, 0]], tajweed: 0, behaviour: 0, attendance: s.mwz };
    setDraft(kept ?? s.exam ?? fresh);
    if (s.exam && !kept) return go("tres");
    go("t");
    if (!kept) {
      const last = await lastExamRangeAction(s.id).catch(() => null);
      if (last) setDraft((d) => (d && d.from[0] === 78 && d.to[0] === 114 ? { ...d, ...last } : d));
    }
  };
  const edit = (d: Draft) => {
    setDraft(d);
    try {
      localStorage.setItem(draftKey(x.id), JSON.stringify(d));
    } catch {}
  };
  const saveExam = async (d: Draft) => {
    edit(d);
    setBusy(true);
    const res = await saveExamAction(day.date, x.id, d).catch(() => ({ error: "network" }));
    setBusy(false);
    if (res.error) return void toast.error(res.error === "الاختبار مغلق" ? "أنهت الإدارة الاختبار" : "لم تُحفظ الدرجة، جرّب مرة أخرى");
    try {
      localStorage.removeItem(draftKey(x.id));
    } catch {}
    patch(x.id, { exam: { ...d, by: "", at: "" } });
    go("tres");
  };

  /* ---------- إنهاء اليوم ---------- */
  const away = S.filter((s) => s.status === "absent" && s.message && !ended?.sent.includes(s.id));
  const finish = useCallback(async () => {
    setBusy(true);
    const res = await endDayAction(day.id, circle.id).catch(() => ({ error: "network", mode: "manual" as const, n: 0, links: [] }));
    setBusy(false);
    if (res.error) {
      go("end");
      return void toast.error(res.error === "network" ? "لم ينتهِ اليوم، تأكد من الاتصال ثم جرّب مرة أخرى" : res.error);
    }
    setEnded((e) => ({ at: new Date().toISOString(), by: "", sent: [...(e?.sent ?? []), ...(res.mode === "manual" ? [] : S.filter((s) => s.status === "absent").map((s) => s.id))] }));
    setResult(res);
    go("fin");
  }, [day.id, circle.id, go, S]);
  useEffect(() => {
    if (view !== "wait") return;
    if (left <= 0) {
      const t = setTimeout(finish, 0);
      return () => clearTimeout(t);
    }
    const t = setTimeout(() => setLeft(left - 1), 1000);
    return () => clearTimeout(t);
  }, [view, left, finish]);

  /* ---------- أجزاء الشاشة ---------- */
  const head = (title: string, sub: string) => <Head title={title} sub={sub} i={style.i} onBack={up} />;
  const stepper = (i: number, n: number) => (
    <div className="st">
      <button type="button" className="ib" style={{ background: "#fff", color: "var(--deep)" }} onClick={up} aria-label="رجوع">
        <Icon name="رجوع" size={22} />
      </button>
      <div className="prog" role="progressbar" aria-valuemin={0} aria-valuemax={n} aria-valuenow={i} aria-label="التقدم">
        <i style={{ width: `${(i / n) * 100}%` }} />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={`/id/${style.i < 0 ? "SHg" : `E${style.i}c`}.svg`} alt="" style={{ right: `${(i / n) * 100}%`, rotate: `${(-i / n) * 360}deg` }} />
      </div>
    </div>
  );
  const grid = (L: Student[], act: (s: Student) => void, done: (s: Student) => string, tag?: (s: Student) => string) => (
    <div className="mgrid">
      {L.map((s) => {
        const d = done(s);
        return (
          <button key={s.id} type="button" className={d ? "dn" : ""} onClick={() => act(s)} aria-label={`${s.name}${d ? `، ${d}` : ""}`}>
            <Arch w={110} h={128} color={d ? "#C3DAC6" : style.color} />
            {!d && <Shamsa i={style.i} w={34} tone="w" />}
            <span>
              {shortName(s.name)}
            </span>
            {d ? <small>{d}</small> : tag?.(s) && <small className="tg">{tag(s)}</small>}
          </button>
        );
      })}
    </div>
  );
  const full = (top: ReactNode, body: ReactNode) => (
    <div className="full step-f">
      <Pattern i={style.i} />
      <div className="mh">
        <Arch w={200} h={224} color="#F6EFE2" />
        {top}
      </div>
      {body}
    </div>
  );

  const screen = (): ReactNode => {
    switch (view) {
      case "home": {
        const marked = S.length - none.length;
        const tested = here.filter((s) => s.exam).length;
        return (
          <>
            <Head title={circle.teacher ? `أهلًا ${first(circle.teacher)}` : "أهلًا بك"} sub={`${circleTitle(fullCircle(circle.name))}، ${day.label}`} i={style.i} round back={back ?? undefined} actions={exit} />
            <main className="pad mx-auto grid w-full max-w-[640px] content-start gap-3">
              {day.past && <p className="note">أنت تفتح يومًا سابقًا، وما تسجّله يُحفظ عليه.</p>}
              {ended && (
                <div className="big sg">
                  <Icon name="صح" size={44} />
                  <span>
                    <b>انتهى يومك</b>جزاك الله خيرًا
                  </span>
                </div>
              )}
              {exam && !exam.over && (
                <p className="note">
                  <b>اليوم يوم الاختبار.</b> خمسة أسئلة لكل طالب، ثم التجويد والسلوك.
                </p>
              )}
              <button type="button" className={`big ${marked === S.length ? "sg" : "w"}`} onClick={() => go("att")}>
                <Icon name="حاضر" size={46} />
                <span>
                  <b>التحضير</b>
                  {marked === S.length ? "اكتمل" : marked ? `بقي ${none.length}` : "من حضر اليوم؟"}
                </span>
                <em>
                  {marked}/{S.length}
                </em>
              </button>
              <button type="button" className={`big ${exam ? "g" : ""}`} onClick={() => go(exam ? "tests" : "tas")}>
                <Icon name={exam ? "اختبار" : "تسميع"} size={46} />
                <span>
                  <b>{exam ? "الاختبار الشهري" : "التسميع"}</b>
                  {exam ? (exam.over ? "أنهته الإدارة، والدرجات محفوظة" : "خمسة أسئلة لكل طالب") : "اختر من يبدأ"}
                </span>
                <em>
                  {exam ? tested : rated}/{here.length}
                </em>
              </button>
              {(!ended || away.length > 0) && (
                <button type="button" className="btn w mt-3" style={{ minHeight: 60, background: "var(--deep)" }} onClick={() => go("end")}>
                  <Icon name="وقت العصر" size={24} />
                  {ended ? "أرسل للغائبين الجدد" : "أنهِ اليوم"}
                </button>
              )}
            </main>
          </>
        );
      }
      case "att":
        return (
          <>
            {head("التحضير", none.length ? `بقي ${nStudents(none.length)}` : "اكتمل التحضير")}
            <main className="pad mx-auto w-full max-w-[760px]">
              <div className="grid gap-2">
                {S.map((s) => (
                  <div key={s.id} className="at">
                    <div>
                      <b>
                        {s.name}
                        {s.leave && !s.status && (
                          <small className="block" style={{ color: "var(--blu)" }}>
                            استأذن عنه والده
                          </small>
                        )}
                      </b>
                      {([["present", "p"], ["late", "l"], ["absent", "a"]] as const).map(([k, c]) => {
                        const on = s.status === k || (k === "absent" && s.status === "excused");
                        return (
                          <button key={k} type="button" className={`k ${c} ${on ? "on" : ""}`} aria-pressed={on} aria-label={`${s.name} ${STATUS[k].label}`} onClick={() => mark(s, k)}>
                            <Icon name={STATUS[k].icon} size={24} />
                            {STATUS[k].label}
                          </button>
                        );
                      })}
                    </div>
                    {(s.status === "absent" || s.status === "excused") && (
                      <div className="ex">
                        <button type="button" className={s.status === "absent" ? "on" : ""} aria-pressed={s.status === "absent"} onClick={() => mark(s, "absent")}>
                          بلا عذر
                        </button>
                        <button type="button" className={s.status === "excused" ? "on" : ""} aria-pressed={s.status === "excused"} onClick={() => mark(s, "excused")}>
                          مستأذن
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
              <div className="footb">
                {none.length ? (
                  <button type="button" className="btn" disabled={busy} onClick={markRest}>
                    {none.length === S.length ? "الكل حاضر" : `الباقون حاضرون، وهم ${none.length}`}
                  </button>
                ) : (
                  <button type="button" className="btn" style={{ background: "var(--deep)" }} disabled={busy} onClick={() => go("home")}>
                    تم التحضير
                  </button>
                )}
              </div>
            </main>
          </>
        );
      case "tas":
      case "tests": {
        const t = view === "tests";
        const off = S.filter((s) => s.status === "absent" || s.status === "excused");
        return (
          <>
            {head(t ? (exam?.over ? "درجات الاختبار" : "من يُختبر الآن؟") : "من يسمّع الآن؟", `${t ? "انتهى" : "سمّع"} ${t ? here.filter((s) => s.exam).length : rated} من ${here.length}`)}
            <main className="pad mx-auto w-full max-w-[860px]">
              {grid(
                here,
                t ? openExam : (s) => openRate(s.id),
                t ? (s) => (s.exam ? `${totalScore(s.exam)} من 100` : "") : (s) => (!s.rate ? "" : s.rate.h === null ? "مراجعة فقط" : RATES[s.rate.h]),
                t ? undefined : (s) => (s.owe.h + s.owe.m ? `تعويض ${s.owe.h + s.owe.m}` : "")
              )}
              {off.length > 0 && <p className="note mt-4">غائب اليوم: {off.map((s) => shortName(s.name)).join("، ")}</p>}
              {!here.length && <p className="wcard text-center">لا يوجد طالب حاضر اليوم.</p>}
            </main>
          </>
        );
      }
      case "rate": {
        const k = parts[step];
        const r = x.rate?.[k];
        const e = k === "h" ? x.rate?.hx : x.rate?.mx;
        return (
          <>
            {stepper(step + 0.6, parts.length)}
            <RatePart
              key={`${x.id}${k}`}
              part={k}
              name={x.name}
              plan={x.plan[k]}
              owe={x.owe[k]}
              start={x.start[k]}
              was={picked[k] ?? (r != null && e ? { r, p: e.p, f: e.f, t: e.t } : null)}
              onDone={(v) => answer(k, v)}
            />
          </>
        );
      }
      case "saved": {
        const r = x.rate ?? { h: null, m: null };
        const won = isMorning(circle.name) ? 0 : tasmeePoints(rules, r).reduce((a, p) => a + p.points, 0);
        const next = PARTS.filter((k) => after(k) > 0);
        return full(
          <Icon name="صح" size={84} />,
          <>
            <h2 tabIndex={-1} className="outline-none">
              بارك الله في {first(x.name)}
            </h2>
            <div className="mt-1 grid gap-2">
              {PARTS.map((k) => {
                const v = r[k];
                const e = k === "h" ? r.hx : r.mx;
                return (
                  v !== null && (
                    <p key={k} className="leading-snug">
                      <b>
                        {v === FAIL ? (k === "h" ? "لم يحفظ درسه" : "لم يحفظ مراجعته") : `${k === "h" ? "الحفظ" : "المراجعة"} ${RATES[v]}`}
                      </b>
                      {e?.f && e.t && v !== FAIL && <small className="block text-[15px]!">{rangeText(e.f, e.t)}</small>}
                    </p>
                  )
                );
              })}
            </div>
            {next.length > 0 ? (
              <div className="mt-3 w-full max-w-[380px] rounded-[20px] bg-white/15 px-5 py-3">
                <b>المطلوب في المرة القادمة</b>
                {next.map((k) => (
                  <p key={k} className="text-[16px]!">
                    {k === "h" ? "الحفظ" : "المراجعة"} {nPages((x.plan[k] ?? 0) + after(k))}، منها تعويض {nPages(after(k))}
                  </p>
                ))}
              </div>
            ) : (
              x.owe.h + x.owe.m > 0 && <p className="mt-3 rounded-full bg-white/15 px-5 py-1.5 font-bold">أتمّ تعويضه، ما شاء الله</p>
            )}
            {won !== 0 && (
              <p className="mt-2 flex items-center gap-2 rounded-full bg-white/15 px-4 py-1.5 font-bold">
                <Art k="COIN" w={30} />
                {won > 0 ? `+${nPoints(won)}` : `خُصم منه ${nPoints(won)}`}
              </p>
            )}
            <button type="button" className="btn g mt-6 w-full max-w-[380px]" style={{ minHeight: 60 }} onClick={() => go("tas")}>
              الطالب التالي
            </button>
            <button type="button" className="lnk mt-1 text-white!" onClick={undoRate}>
              تراجع
            </button>
          </>
        );
      }
      case "end": {
        const L = here.filter((s) => (exam ? !s.exam : !s.rate));
        return (
          <>
            {head("إنهاء اليوم", day.label)}
            <main className="pad mx-auto grid w-full max-w-[640px] content-start gap-3">
              {none.length ? (
                <button type="button" className="big g" onClick={() => go("att")}>
                  <Icon name="تنبيه" size={42} />
                  <span>
                    <b>بقي {nStudents(none.length)} بلا تحضير</b>حضّرهم أولًا، حتى لا تصل رسالة بالخطأ
                  </span>
                </button>
              ) : (
                <>
                  <div className="grid grid-cols-3 gap-2 text-center">
                    {[[here.length, "حضروا"], [S.filter((s) => s.status === "absent").length, "غابوا"], [S.filter((s) => s.status === "excused").length, "استأذنوا"]].map(([n, t]) => (
                      <div key={t} className="wcard">
                        <b className="block text-[30px] leading-tight">{n}</b>
                        {t}
                      </div>
                    ))}
                  </div>
                  {L.length > 0 && (
                    <p className="note">
                      {exam ? "لم يُختبر" : "لم يسمّع"} من الحاضرين: {L.map((s) => shortName(s.name)).join("، ")}. تستطيع إنهاء اليوم رغم ذلك.
                    </p>
                  )}
                  {away.length ? (
                    <>
                      <b className="text-[20px]">{send === "manual" ? "رسائل الغياب، ترسلها من جوالك بعد الإنهاء" : `${absents(away.length)} تنتظر إنهاء اليوم`}</b>
                      {away.map((s) => (
                        <div key={s.id} className="wcard">
                          <b>إلى والد {first(s.name)}</b>
                          <span className="block whitespace-pre-line" style={{ unicodeBidi: "plaintext" }}>
                            {s.message}
                          </span>
                        </div>
                      ))}
                    </>
                  ) : (
                    <div className="big sg">
                      <Icon name="تكريم" size={42} />
                      <span>
                        <b>{S.some((s) => s.status === "absent") ? "لا جوال لأهل من غاب" : "لم يغب أحد بلا عذر"}</b>لا رسائل اليوم
                      </span>
                    </div>
                  )}
                </>
              )}
              <div className="footb">
                <button
                  type="button"
                  className="btn"
                  style={{ background: "var(--deep)" }}
                  disabled={none.length > 0 || busy}
                  onClick={() => {
                    if (away.length && send !== "manual") {
                      setLeft(WAIT);
                      go("wait");
                    } else void finish();
                  }}
                >
                  {busy ? "لحظة" : away.length && send !== "manual" ? `أنهِ اليوم وأرسل ${count(away.length, "الرسالة", "الرسالتين", "رسائل", "رسالة")}` : "أنهِ اليوم"}
                </button>
              </div>
            </main>
          </>
        );
      }
      case "wait":
        return full(
          <em aria-live="off">{Math.max(0, left)}</em>,
          <>
            <h2 tabIndex={-1} className="outline-none">
              الرسائل في الطريق
            </h2>
            <p>وصل طالب متأخر؟ أوقفها الآن.</p>
            <button type="button" className="btn g mt-6 w-full max-w-[380px]" style={{ minHeight: 60 }} disabled={busy} onClick={up}>
              أوقف الإرسال
            </button>
          </>
        );
      case "fin":
        return full(
          <Shamsa i={style.i} w={112} />,
          <>
            <h2 tabIndex={-1} className="outline-none">
              جزاك الله خيرًا
            </h2>
            <p>
              {result?.mode === "trial" && result.n > 0
                ? (result.note ?? `في الموقع الرسمي تصل الآن ${absents(result.n)} إلى الأهل. هذه تجربة، فلم يُرسل شيء.`)
                : result?.mode === "auto" && result.n > 0
                  ? `وصلت ${absents(result.n)} إلى الأهل`
                  : result?.links.length
                    ? "انتهى اليوم. بقي أن ترسل للغائبين من واتساب جوالك."
                    : "انتهى اليوم بلا رسائل غياب"}
            </p>
            {!!result?.links.length && (
              <div className="list mt-4 w-full max-w-[420px] text-start" style={{ color: "var(--deep)" }}>
                {result.links.map((l) => (
                  <a key={l.id} href={l.url} target="_blank" rel="noopener noreferrer" className="li" onClick={() => setSentLinks((s) => new Set(s).add(l.id))}>
                    <Icon name={sentLinks.has(l.id) ? "صح" : "إرسال"} size={24} />
                    <span className="x">
                      <b>{l.name}</b>
                    </span>
                    <span className="lnk">{sentLinks.has(l.id) ? "فُتحت" : "أرسل"}</span>
                  </a>
                ))}
              </div>
            )}
            <button type="button" className="btn g mt-6 w-full max-w-[380px]" onClick={() => go("home")}>
              الرئيسية
            </button>
          </>
        );
      case "t":
        return draft && <>
          {stepper(step + 0.5, 8)}
          <ExamStep key={`${x.id}${step}`} step={step} draft={draft} name={x.name} busy={busy} onChange={edit} onNext={(d) => (step < 7 ? (edit(d), setStep(step + 1), window.scrollTo(0, 0)) : void saveExam(d))} />
        </>;
      case "tres":
        return (
          x.exam &&
          full(
            <div>
              <em>{totalScore(x.exam)}</em>من 100
            </div>,
            <>
              <h2 tabIndex={-1} className="outline-none">
                {x.name}
              </h2>
              <p>
                الحفظ {hifzScore(x.exam.q)}، التجويد {x.exam.tajweed}، السلوك {x.exam.behaviour}
              </p>
              <p>المواظبة {x.exam.attendance}، من سجل الحضور</p>
              <button type="button" className="btn g mt-6 w-full max-w-[380px]" style={{ minHeight: 60 }} onClick={() => go("tests")}>
                {exam?.over ? "رجوع" : "الطالب التالي"}
              </button>
              {!exam?.over && (
                <button
                  type="button"
                  className="lnk mt-1 text-white!"
                  onClick={() => {
                    setDraft(x.exam);
                    setStep(0);
                    go("t");
                  }}
                >
                  تعديل الاختبار
                </button>
              )}
            </>
          )
        );
    }
  };

  return (
    <div ref={main} className="flex flex-1 flex-col" style={circleVars(style)}>
      {screen()}
    </div>
  );
}

function ExamStep({ step, draft, name, busy, onChange, onNext }: { step: number; draft: Draft; name: string; busy: boolean; onChange: (d: Draft) => void; onNext: (d: Draft) => void }) {
  const H = ({ children }: { children: ReactNode }) => (
    <>
      <span>{name}</span>
      <h2 tabIndex={-1} className="outline-none">
        {children}
      </h2>
    </>
  );
  if (step === 0) {
    const pick = (k: "from" | "to", t: string) => {
      const v = draft[k];
      return (
        <div className="mt-5">
          <b className="text-[19px]">{t}</b>
          <div className="mt-1.5 grid grid-cols-[1fr_110px] gap-2">
            <select className="inp" aria-label={`${t} سورة`} value={v[0]} onChange={(e) => onChange({ ...draft, [k]: [+e.target.value, k === "from" ? 1 : SURAHS[+e.target.value - 1][1]] })}>
              {SURAHS.map(([s], j) => (
                <option key={s} value={j + 1}>
                  {s}
                </option>
              ))}
            </select>
            <select className="inp" aria-label={`${t} آية`} value={v[1]} onChange={(e) => onChange({ ...draft, [k]: [v[0], +e.target.value] })}>
              {Array.from({ length: SURAHS[v[0] - 1][1] }, (_, j) => (
                <option key={j}>{j + 1}</option>
              ))}
            </select>
          </div>
        </div>
      );
    };
    return (
      <main className="qs step-f">
        {H({ children: "ما مقدار حفظه؟" })}
        {pick("from", "من")}
        {pick("to", "إلى")}
        <button type="button" className="btn w mt-auto" style={{ minHeight: 60 }} onClick={() => onNext(draft)}>
          ابدأ الأسئلة
        </button>
      </main>
    );
  }
  if (step < 6) {
    const q = draft.q[step - 1];
    const add = (k: 0 | 1, d: number) => {
      const n: [number, number] = [...q];
      n[k] = Math.max(0, Math.min(99, n[k] + d));
      onChange({ ...draft, q: draft.q.map((o, j) => (j === step - 1 ? n : o)) });
    };
    return (
      <main className="qs step-f">
        {H({ children: `السؤال ${["الأول", "الثاني", "الثالث", "الرابع", "الخامس"][step - 1]}` })}
        <div className="mt-2 flex items-center justify-between rounded-2xl bg-white px-4 py-2.5">
          درجة الحفظ
          <b className="text-[20px]">{hifzScore(draft.q)} من 50</b>
        </div>
        <div className="zz">
          {([[0, "خطأ جلي", "ينقص درجة", "#A8321E"], [1, "خطأ يسير", "ينقص نصف درجة", "#8A5A0A"]] as const).map(([k, t, s, c]) => (
            <div key={k}>
              <button type="button" className="z" style={{ background: c }} onClick={() => add(k, 1)} aria-label={`${t}، ${q[k]}`}>
                <em>{q[k]}</em>
                {t}
                <small>{s}</small>
              </button>
              <button type="button" className="mn" disabled={!q[k]} onClick={() => add(k, -1)}>
                إنقاص واحد
              </button>
            </div>
          ))}
        </div>
        <button type="button" className="btn w mt-4" style={{ minHeight: 60 }} onClick={() => onNext(draft)}>
          {step < 5 ? "السؤال التالي" : "انتهت الأسئلة"}
        </button>
      </main>
    );
  }
  const k = step === 6 ? "tajweed" : "behaviour";
  const M = step === 6 ? 20 : 15;
  return (
    <main className="qs step-f">
      {H({ children: step === 6 ? "كيف تجويده؟" : "كيف سلوكه؟" })}
      <p>من {M} درجة</p>
      <div className="num">
        {Array.from({ length: M }, (_, j) => M - j).map((n) => (
          <button key={n} type="button" className={draft[k] === n ? "on" : ""} disabled={busy} onClick={() => onNext({ ...draft, [k]: n })}>
            {n}
          </button>
        ))}
      </div>
    </main>
  );
}
