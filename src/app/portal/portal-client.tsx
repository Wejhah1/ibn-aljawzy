"use client";

import { useEffect, useState, useTransition } from "react";
import { parentLogoutAction, sendParentNoteAction, deleteParentNoteAction, setLeaveAction } from "./actions";
import { PushNotificationToggleCompact } from "@/components/push-notification-toggle";
import { hijriDateTime, hijriWeekday } from "@/lib/date";
import { circleRef, circleStyle, isMorning } from "@/lib/id/circles";
import { cardBack, studentCard } from "@/lib/id/boards";
import { levelOf } from "@/lib/id/levels";
import { firstName, fmt, nJuz } from "@/lib/id/words";
import { RATES, RATE_COLORS } from "@/lib/tasmee";
import type { IconName } from "@/lib/id/icons";
import { Art, circleVars, Go, Head, Icon, JuzRing, Medal, Row, Section, Shamsa, Sq, STATUS, STATUS_KEYS, type Status } from "@/components/id/ui";
import { LeaderView, type CircleAvg, type LeaderRow } from "@/components/id/leader-view";
import { BoardView } from "@/components/id/board";
import { Attachment, useWaPulse } from "@/components/wa-chat";
import type { Lang } from "@/lib/lang";
import { MorningPortal } from "./morning-portal";

interface Note {
  id: string;
  sender: string;
  message: string;
  createdAt: string;
  wa?: boolean;
  mime?: string;
}
export interface Student {
  id: string;
  code: string;
  fullName: string;
  circleName: string | null;
  groupName: string | null;
  photoUrl: string | null;
  meetingUrl: string | null;
  totalPoints: number;
  rank: number;
  juz: number | null;
  examScore: number | null;
  onLeave: boolean;
  tasmee: { date: string; h: number | null; m: number | null; by: string; hr: string; mr: string; hrEn: string; mrEn: string }[];
  /** ما عليه من تعويض، أو فارغ */
  owed: string;
  owe: { h: number; m: number };
  attendance: Record<Status, number>;
  attendanceRate: number | null;
  recentDays: { date: string; status: Status | null }[];
  achievements: { name: string; icon: string | null }[];
  badges: { name: string; icon: string | null }[];
  monthlyResults: { periodLabel: string; percentage: number | null; statusText: string | null }[];
  notes: Note[];
}
export interface Day {
  id: string;
  date: string;
}

const TABS: [string, IconName][] = [
  ["ابني", "بيت"],
  ["التقدم", "ختمة"],
  ["الصدارة", "تكريم"],
  ["الرسائل", "رسالة"],
  ["البطاقة", "بطاقة"],
];
const DID: Record<Status, string> = { present: "حضر", late: "حضر متأخرًا", absent: "غاب", excused: "استأذن" };
const rating = (t?: { h: number | null; m: number | null }) =>
  t && [t.h != null ? `الحفظ ${RATES[t.h]}` : "", t.m != null ? `المراجعة ${RATES[t.m]}` : ""].filter(Boolean).join("، و");

export function PortalClient({ students, live, today, next, leaders, circles, contactPhone, lang }: { lang: Lang; students: Student[]; live: boolean; today: Day | null; next: Day | null; leaders: LeaderRow[]; circles: CircleAvg[]; contactPhone: string }) {
  useWaPulse(live);
  const [id, setId] = useState(students[0].id);
  const [tab, setTab] = useState(0);
  const s = students.find((x) => x.id === id) ?? students[0];
  const st = circleStyle(s.circleName);
  const go = (k: number) => {
    setTab(k);
    window.scrollTo(0, 0);
  };
  const name = firstName(s.fullName);

  if (isMorning(s.circleName))
    return tab === 3 ? (
      <div dir={lang === "en" ? "ltr" : "rtl"} lang={lang} className="flex flex-1 flex-col" style={circleVars(st)}>
        <Messages key={s.id} s={s} students={students} en={lang === "en"} onBack={() => go(0)} />
      </div>
    ) : (
      <MorningPortal s={s} students={students} today={today} next={next} lang={lang} pick={setId} openMessages={() => go(3)} />
    );

  return (
    <div className="flex flex-1 flex-col pb-[calc(70px+env(safe-area-inset-bottom))]" style={circleVars(st)}>
      {tab === 0 && <Home s={s} students={students} today={today} next={next} pick={setId} go={go} />}
      {tab === 1 && <Progress s={s} />}
      {tab === 2 && (
        <div className="flex flex-1 flex-col">
          <LeaderView rows={leaders} circles={circles} me={s.rank ? { row: { id: `me-${s.id}`, name, circle: s.circleName, points: s.totalPoints }, rank: s.rank } : undefined} />
        </div>
      )}
      {tab === 3 && <Messages key={s.id} s={s} students={students} />}
      {tab === 4 && (
        <>
          <Head title={`بطاقة ${name}`} sub="اعرضها عند باب الحلقة إذا نسي بطاقته" i={st.i} />
          <div className="pad grid content-start gap-[18px]" style={{ maxWidth: 560 }}>
            <BoardView className="off" board={studentCard({ name: s.fullName, no: s.code, circle: circleRef(s.circleName), photoUrl: s.photoUrl }, !!s.photoUrl)} />
            <BoardView className="off" board={cardBack(circleRef(s.circleName), contactPhone)} />
          </div>
        </>
      )}
      <nav className="navb grid-cols-5" aria-label="التنقل">
        {TABS.map(([t, ic], k) => (
          <button key={t} type="button" aria-current={k === tab ? "page" : undefined} onClick={() => go(k)}>
            <Icon name={ic} size={26} />
            {t}
          </button>
        ))}
      </nav>
    </div>
  );
}

function Home({ s, students, today, next, pick, go }: { s: Student; students: Student[]; today: Day | null; next: Day | null; pick: (id: string) => void; go: (k: number) => void }) {
  const st = circleStyle(s.circleName);
  const name = firstName(s.fullName);
  const lv = levelOf(s.totalPoints);
  const last = s.recentDays[s.recentDays.length - 1];
  const day = today ? { date: today.date, status: s.recentDays.find((d) => d.date === today.date)?.status ?? null } : last;
  const now = !!today;
  const t = day && s.tasmee.find((x) => x.date === day.date);
  const status = day?.status ?? null;
  const note = chatOf(students).findLast((n) => n.sender === "admin");
  const when = now ? "اليوم" : day ? `يوم ${hijriWeekday(day.date)}` : "";
  return (
    <>
      <Head
        title="أهلًا بك"
        i={st.i}
        round
        actions={
          <form action={parentLogoutAction}>
            <button type="submit" className="ib" aria-label="تسجيل الخروج">
              <Icon name="خروج" size={22} />
            </button>
          </form>
        }
      >
        <div className="mt-3 flex gap-2.5 overflow-x-auto no-scrollbar">
          {students.map((c) => {
            const on = c.id === s.id;
            const cs = circleStyle(c.circleName);
            return (
              <button key={c.id} type="button" aria-pressed={on} onClick={() => pick(c.id)} className="flex min-h-[58px] min-w-[150px] flex-1 items-center gap-2.5 rounded-[18px] px-3 py-2 text-start" style={on ? { background: "#fff", color: cs.color } : { background: "rgb(255 255 255 / .14)" }}>
                <Shamsa i={cs.i} w={38} tone={on ? "c" : "w"} />
                <span className="leading-snug">
                  <b>{firstName(c.fullName)}</b>
                  <small className="block">{cs.short}</small>
                </span>
              </button>
            );
          })}
        </div>
      </Head>
      <div className="pad">
        <div className="two">
          <div className="grid gap-[26px]">
            {s.meetingUrl && (
              <a href={s.meetingUrl} target="_blank" rel="noopener noreferrer" className="big g">
                <Icon name="دخول" size={40} />
                <span>
                  <b>الحلقة اليوم عن بعد</b>
                  اضغط لدخول الدرس
                </span>
              </a>
            )}
            <div className="flex items-center gap-3.5 rounded-[22px] px-[18px] py-3.5" style={status ? { background: STATUS[status].bg, color: STATUS[status].fg } : { background: "#E3EDE2" }}>
              <Icon name={status ? STATUS[status].icon : "وقت العصر"} size={44} />
              <div className="leading-snug">
                <b className="text-[20px]">{status ? `${DID[status]} ${name} ${when}` : now ? "لم يُسجَّل حضوره بعد" : "لا حلقة اليوم"}</b>
                <br />
                <span style={{ color: "var(--deep)" }}>{rating(t || undefined) || (now ? "يظهر تقييمه هنا بعد التسميع" : next ? `الحلقة القادمة ${hijriWeekday(next.date)}` : "انتهى الموسم")}</span>
              </div>
            </div>
            {s.owed && (
              <div className="note flex items-center gap-3.5" style={{ borderRadius: 22, padding: "14px 18px" }}>
                <Icon name="حفظ" size={40} />
                <div className="leading-snug">
                  <b className="text-[18px]">عليه تعويض</b>
                  <br />
                  {s.owed}. يسمّعه مع درسه القادم.
                </div>
              </div>
            )}
            <Section title="نقاطه">
              <div className="coin">
                <div className="bgs">
                  <Art k="SH2" w={300} />
                </div>
                <div className="flex items-center gap-3.5">
                  <Art k="COIN" w={64} />
                  <span className="flex-1 leading-tight">
                    <b className="text-[36px]" style={{ color: "var(--gold)" }}>
                      {fmt(s.totalPoints)}
                    </b>
                    <br />
                    {lv.level < 5 ? `باقي ${fmt(lv.left)} للمستوى ${lv.level + 1}` : "أعلى مستوى"}
                  </span>
                  <Art k={`L${lv.level}`} w={74} alt={`المستوى ${lv.level}`} />
                </div>
                <div className="pbar my-3.5" style={{ background: "#2B5D49" }}>
                  <i style={{ width: `${lv.pct}%`, background: "var(--gold)" }} />
                </div>
                <button type="button" className="btn g w" onClick={() => go(2)}>
                  شاهد ترتيبه
                </button>
              </div>
            </Section>
            {s.recentDays.length > 0 && (
              <Section title="آخر الأيام">
                <div className="grid grid-cols-5 gap-[7px] text-center">
                  {s.recentDays.map((d) => (
                    <div key={d.date}>
                      <small>{hijriWeekday(d.date).split(" ")[0]}</small>
                      <div className="mt-1 grid h-[46px] place-items-center rounded-[14px]" style={d.status ? { background: STATUS[d.status].bg, color: STATUS[d.status].fg } : { background: "#E7EEE5" }} aria-label={d.status ? STATUS[d.status].label : "لم يُسجَّل"}>
                        {d.status ? <Icon name={STATUS[d.status].icon} size={24} /> : "—"}
                      </div>
                    </div>
                  ))}
                </div>
              </Section>
            )}
          </div>
          <div className="grid content-start gap-3.5">
            {s.juz != null && (
              <div className="wcard text-center">
                <JuzRing done={s.juz} style={st} />
                <h2 className="mt-1.5">{s.juz >= 30 ? "ختم القرآن، ما شاء الله" : s.juz === 0 ? "يحفظ في جزئه الأول" : `أتمّ ${nJuz(s.juz)}`}</h2>
              </div>
            )}
            <div className="list">
              {s.examScore !== null && <Row start={<Sq icon="اختبار" />} title={`نتيجة الاختبار الشهري، ${s.examScore} من 100`} sub={`درجات ${name} في كل جانب`} end={<Go />} href={`/portal/report?student=${s.id}&kind=exam`} />}
              <Row start={<Sq icon="تقرير" />} title="تقرير الأسبوع" sub={`حضور ${name} وتسميعه في صفحة`} end={<Go />} href={`/portal/report?student=${s.id}&kind=week`} />
              <Row start={<Sq icon="جدول" />} title="تقرير الشهر" sub="احفظه صورة أو اطبعه" end={<Go />} href={`/portal/report?student=${s.id}&kind=month`} />
              <Row start={<Sq icon="رسالة" />} title="الرسائل" sub={note?.message ?? "راسل إدارة الحلقات"} end={<Go />} onClick={() => go(3)} />
              <Row start={<Sq icon="بطاقة" />} title={`بطاقة ${name}`} sub="اعرضها إذا نسي بطاقته" end={<Go />} onClick={() => go(4)} />
            </div>
            {next && <LeaveButton key={s.id} s={s} next={next} />}
            <div className="flex justify-center">
              <PushNotificationToggleCompact />
            </div>
          </div>
        </div>
      </div>
    </>
  );
}

function LeaveButton({ s, next }: { s: Student; next: Day }) {
  const [on, setOn] = useState(s.onLeave);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const flip = () =>
    start(async () => {
      const r = await setLeaveAction(s.id, !on).catch(() => ({ error: "تعذّر الإرسال، تأكد من الاتصال" }));
      setError(r.error ?? "");
      if (!r.error) setOn(!on);
    });
  return (
    <div>
      <button type="button" className={`btn w ${on ? "s" : "o"}`} disabled={pending} onClick={flip} aria-pressed={on}>
        <Icon name={on ? "صح" : "مستأذن"} size={22} />
        {on ? `استأذنت له ${hijriWeekday(next.date)}، اضغط للإلغاء` : `ابني لن يحضر ${hijriWeekday(next.date)}`}
      </button>
      {error && <p className="mt-2 text-center text-danger">{error}</p>}
    </div>
  );
}

function Progress({ s }: { s: Student }) {
  const st = circleStyle(s.circleName);
  const medals = [...s.badges, ...s.achievements];
  return (
    <>
      <Head title={`تقدّم ${firstName(s.fullName)}`} sub={s.circleName ?? undefined} i={st.i} />
      <div className="pad">
        <div className="two">
          <div className="grid content-start gap-[26px]">
            <Section title={s.attendanceRate != null ? `حضوره ${s.attendanceRate}% هذا الموسم` : "الحضور"}>
              <div className="grid grid-cols-4 gap-2 text-center">
                {STATUS_KEYS.map((k) => (
                  <div key={k} className="rounded-[18px] px-1 py-3" style={{ background: STATUS[k].bg, color: STATUS[k].fg }}>
                    <b className="text-[26px] leading-tight">{s.attendance[k]}</b>
                    <small className="block">{STATUS[k].label}</small>
                  </div>
                ))}
              </div>
            </Section>
            <Section title="الأوسمة">
              {medals.length ? (
                <div className="grid grid-cols-3 gap-2.5 text-center">
                  {medals.map((m, k) => (
                    <div key={k} className="rounded-[20px] bg-white px-1.5 py-3.5">
                      <Medal name={m.name} w={64} />
                      <b className="mt-1.5 block text-[14px] leading-snug">{m.name}</b>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="wcard">أول وسام في الطريق بإذن الله.</p>
              )}
            </Section>
            {s.monthlyResults.length > 0 && (
              <Section title="الاختبارات الشهرية">
                <div className="list">
                  {s.monthlyResults.map((m, k) => (
                    <Row key={k} start={<Sq icon="اختبار" />} title={m.periodLabel} sub={m.percentage != null ? (m.statusText ?? undefined) : undefined} end={<b className="text-[22px]" style={{ color: "var(--c)" }}>{m.percentage != null ? m.percentage : m.statusText}</b>} />
                  ))}
                </div>
              </Section>
            )}
          </div>
          <Section title="سجل التسميع">
            {s.tasmee.length ? (
              <div className="list">
                {s.tasmee.slice(0, 20).map((t) => (
                  <div key={t.date} className="li">
                    <Sq icon="تسميع" />
                    <span className="x">
                      <b>{hijriWeekday(t.date)}</b>
                      <small>
                        {t.h != null && (
                          <>
                            الحفظ <b style={{ color: RATE_COLORS[t.h] }}>{RATES[t.h]}</b>
                            {t.hr && <span className="block">{t.hr}</span>}
                          </>
                        )}
                        {t.h != null && t.m != null && !t.hr && "، "}
                        {t.m != null && (
                          <>
                            المراجعة <b style={{ color: RATE_COLORS[t.m] }}>{RATES[t.m]}</b>
                            {t.mr && <span className="block">{t.mr}</span>}
                          </>
                        )}
                      </small>
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="wcard">يظهر هنا تقييم كل يوم بعد أن يسمّع للمعلم.</p>
            )}
          </Section>
        </div>
      </div>
    </>
  );
}

/** محادثة واحدة لولي الأمر مهما كثر أبناؤه، فرسالة واتساب تأتي من جواله لا من ابن بعينه */
const chatOf = (students: Student[]) => students.flatMap((x) => x.notes.map((n) => ({ ...n, of: x }))).sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));

function Messages({ s, students, en, onBack }: { s: Student; students: Student[]; en?: boolean; onBack?: () => void }) {
  const t = (ar: string, e: string) => (en ? e : ar);
  const many = students.length > 1;
  // رسالته الجديدة تظهر فورًا، ثم تحل محلها النسخة المحفوظة حين تصل من الخادم
  const [fresh, setFresh] = useState<{ on: Note[]; list: Note[] }>({ on: s.notes, list: [] });
  const [gone, setGone] = useState<string[]>([]);
  const saved = chatOf(students);
  const notes = [...saved, ...(fresh.on === s.notes ? fresh.list.map((n) => ({ ...n, of: s })) : [])].filter((n) => !gone.includes(n.id));
  const last = notes.at(-1)?.id;
  useEffect(() => {
    if (last) window.scrollTo({ top: document.documentElement.scrollHeight });
  }, [last]);
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const send = () => {
    const message = text.trim();
    if (!message || pending) return;
    start(async () => {
      const r = await sendParentNoteAction(s.id, message).catch(() => ({ error: "تعذّر الإرسال، تأكد من الاتصال" }));
      setError(r.error ? t(r.error, "Could not send. Check your connection and try again.") : "");
      if (r.error) return;
      setFresh((f) => {
        const list = f.on === s.notes ? f.list : [];
        return { on: s.notes, list: [...list, { id: `temp-${list.length}`, sender: "parent", message, createdAt: new Date().toISOString() }] };
      });
      setText("");
    });
  };
  const remove = async (id: string, of: string) => {
    const r = await deleteParentNoteAction(of, id).catch(() => ({ error: "تعذّر الحذف" }));
    if (r.error) setError(t(r.error, "Could not delete. Try again."));
    else setGone((g) => [...g, id]);
  };
  return (
    <>
      <Head
        title={t("الرسائل", "Messages")}
        sub={t("بينك وبين إدارة الحلقات", "You and the school")}
        i={circleStyle(s.circleName).i}
        actions={
          onBack && (
            <button type="button" className="ib px-3.5! w-auto! font-bold" onClick={onBack}>
              {t("رجوع", "Back")}
            </button>
          )
        }
      />
      <div className="pad flex flex-1 flex-col" style={{ maxWidth: 760 }}>
        <div className="grid flex-1 content-start gap-3">
          {!notes.length && <p className="wcard text-center">{t("اكتب رسالتك في الأسفل، وتصل إلى الإدارة مباشرة.", "Write your message below, in any language. It goes straight to the school.")}</p>}
          {notes.map((n) => {
            const mine = n.sender === "parent";
            return (
              <div key={n.id} className="max-w-[85%] rounded-[20px] px-4 py-3" style={mine ? { background: "var(--c)", color: "#fff", justifySelf: "start" } : { background: "#fff", justifySelf: "end" }}>
                {n.mime && <Attachment id={n.id} mime={n.mime} />}
                <p className="whitespace-pre-line [overflow-wrap:anywhere]">{n.message}</p>
                <small className="flex items-center gap-3 opacity-80">
                  <span>
                    {[!mine && t("الإدارة", "School"), many && t(`عن ${firstName(n.of.fullName)}`, `About ${firstName(n.of.fullName)}`), n.wa && t("في واتساب", "on WhatsApp"), en ? new Date(n.createdAt).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Riyadh" }) : hijriDateTime(n.createdAt)].filter(Boolean).join(t("، ", ", "))}
                  </span>
                  {mine && !n.wa && !n.id.startsWith("temp-") && (
                    <button type="button" className="min-h-8 underline" onClick={() => remove(n.id, n.of.id)}>
                      {t("احذفها", "Delete")}
                    </button>
                  )}
                </small>
              </div>
            );
          })}
        </div>
        {error && <p className="mt-3 text-center text-danger">{error}</p>}
        <form
          className="mt-4 flex gap-2.5"
          onSubmit={(e) => {
            e.preventDefault();
            send();
          }}
        >
          <input className="inp m-0! flex-1" value={text} onChange={(e) => setText(e.target.value)} placeholder={many ? t(`اكتب رسالتك عن ${firstName(s.fullName)}`, `Message about ${firstName(s.fullName)}`) : t("اكتب رسالتك", "Your message")} aria-label={t("رسالتك", "Your message")} maxLength={1000} />
          <button type="submit" className="btn w-[54px] shrink-0 p-0!" disabled={!text.trim() || pending} aria-label={t("إرسال", "Send")}>
            <Icon name="إرسال" size={22} />
          </button>
        </form>
      </div>
    </>
  );
}
