"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { hijriShort, hijriWeekday } from "@/lib/date";
import { circleStyle } from "@/lib/id/circles";
import { dateEn, owedEn, RATES_EN, shortEn, STATUS_EN, weekdayEn } from "@/lib/id/english";
import { firstName } from "@/lib/id/words";
import { saveLang, type Lang } from "@/lib/lang";
import { RATES, RATE_COLORS } from "@/lib/tasmee";
import { circleVars, Go, Head, Icon, Row, Section, Shamsa, Sq, STATUS } from "@/components/id/ui";
import { parentLogoutAction, setLeaveAction } from "./actions";
import type { Day, Student } from "./portal-client";

/** بوابة أهل الحلقة الصباحية: صفحة واحدة بلا نقاط ولا صدارة، بالعربية أو الإنجليزية */
export function MorningPortal({ s, students, today, next, lang, pick, openMessages }: { s: Student; students: Student[]; today: Day | null; next: Day | null; lang: Lang; pick: (id: string) => void; openMessages: () => void }) {
  const router = useRouter();
  const en = lang === "en";
  const t = (ar: string, e: string) => (en ? e : ar);
  const style = circleStyle(s.circleName);
  const name = firstName(s.fullName);
  const day = (d: string) => (en ? dateEn(d) : hijriWeekday(d));
  const last = today ? { date: today.date, status: s.recentDays.find((d) => d.date === today.date)?.status ?? null } : s.recentDays.at(-1);
  const status = last?.status ?? null;
  const heard = last && s.tasmee.find((x) => x.date === last.date);
  const rates = en ? RATES_EN : RATES;
  const report = (kind: string) => `/portal/report?student=${s.id}&kind=${kind}`;
  const flip = () => {
    saveLang(en ? "ar" : "en");
    router.refresh();
  };

  return (
    <div dir={en ? "ltr" : "rtl"} lang={lang} className="flex flex-1 flex-col text-start" style={circleVars(style)}>
      <Head
        title={t("أهلًا بك", "Welcome")}
        sub={t("الحلقة الصباحية", "Morning Quran class")}
        i={style.i}
        round
        actions={
          <>
            <button type="button" className="ib px-3.5! w-auto! font-bold" onClick={flip} lang={en ? "ar" : "en"}>
              {en ? "العربية" : "English"}
            </button>
            <form action={parentLogoutAction}>
              <button type="submit" className="ib" aria-label={t("تسجيل الخروج", "Sign out")}>
                <Icon name="خروج" size={22} />
              </button>
            </form>
          </>
        }
      >
        <div className="mt-3 flex gap-2.5 overflow-x-auto no-scrollbar">
          {students.map((c) => {
            const on = c.id === s.id;
            const cs = circleStyle(c.circleName);
            return (
              <button key={c.id} type="button" aria-pressed={on} onClick={() => pick(c.id)} className="flex min-h-[58px] min-w-[150px] flex-1 items-center gap-2.5 rounded-[18px] px-3 py-2 text-start" style={on ? { background: "#fff", color: cs.color } : { background: "rgb(255 255 255 / .16)", color: "#fff" }}>
                <Shamsa i={cs.i} w={38} tone={on ? "c" : "w"} />
                <b className="leading-snug">{firstName(c.fullName)}</b>
              </button>
            );
          })}
        </div>
      </Head>
      <div className="pad">
        <div className="two">
          <div className="grid content-start gap-[22px]">
            <div className="flex items-center gap-3.5 rounded-[22px] px-[18px] py-3.5" style={status ? { background: STATUS[status].bg, color: STATUS[status].fg } : { background: "#fff" }}>
              <Icon name={status ? STATUS[status].icon : "جدول"} size={44} />
              <div className="leading-snug">
                <b className="text-[20px]">{status ? t(STATUS[status].label, STATUS_EN[status]) : today ? t("لم يُسجَّل حضوره بعد", "Not marked yet today") : t("لا حلقة اليوم", "No class today")}</b>
                <br />
                <span style={{ color: "var(--deep)" }}>{status && last ? day(last.date) : next ? `${t("الحلقة القادمة", "Next class:")} ${day(next.date)}` : ""}</span>
              </div>
            </div>
            {heard && (heard.h !== null || heard.m !== null) && (
              <div className="list">
                {heard.h !== null && <Heard title={t("الحفظ", "New lesson")} rate={rates[heard.h]} color={RATE_COLORS[heard.h]} range={en ? heard.hrEn : heard.hr} />}
                {heard.m !== null && <Heard title={t("المراجعة", "Revision")} rate={rates[heard.m]} color={RATE_COLORS[heard.m]} range={en ? heard.mrEn : heard.mr} />}
              </div>
            )}
            {(s.owe.h > 0 || s.owe.m > 0) && (
              <div className="note flex items-center gap-3.5" style={{ borderRadius: 22, padding: "14px 18px" }}>
                <Icon name="حفظ" size={40} />
                <div className="leading-snug">
                  <b className="text-[18px]">{t("عليه تعويض", "Pages to make up")}</b>
                  <br />
                  {en ? `${owedEn(s.owe.h, s.owe.m)}. Please help him prepare them at home.` : `${s.owed}. يسمّعه مع درسه القادم.`}
                </div>
              </div>
            )}
            {s.recentDays.length > 0 && (
              <Section title={t("آخر الأيام", "Last days")}>
                <div className="grid grid-cols-5 gap-[7px] text-center">
                  {s.recentDays.map((d) => (
                    <div key={d.date}>
                      <small className="block leading-tight">
                        {en ? weekdayEn(d.date).slice(0, 3) : hijriWeekday(d.date).split(" ")[0]}
                        <br />
                        {en ? shortEn(d.date) : hijriShort(d.date)}
                      </small>
                      <div className="mt-1 grid h-[46px] place-items-center rounded-[14px]" style={d.status ? { background: STATUS[d.status].bg, color: STATUS[d.status].fg } : { background: "#fff" }} aria-label={d.status ? t(STATUS[d.status].label, STATUS_EN[d.status]) : t("لم يُسجَّل", "Not marked")}>
                        {d.status ? <Icon name={STATUS[d.status].icon} size={24} /> : "—"}
                      </div>
                    </div>
                  ))}
                </div>
              </Section>
            )}
          </div>
          <div className="grid content-start gap-3.5">
            <div className="list">
              {s.examScore !== null && <Row start={<Sq icon="اختبار" />} title={t(`نتيجة الاختبار، ${s.examScore} من 100`, `Test result: ${s.examScore} of 100`)} end={<Go />} href={report("exam")} />}
              <Row start={<Sq icon="تقرير" />} title={t("تقرير الأسبوع", "Weekly report")} sub={t("حضوره وتسميعه يومًا بيوم", "Attendance and recitation, day by day")} end={<Go />} href={report("week")} />
              <Row start={<Sq icon="جدول" />} title={t("تقرير الشهر", "Monthly report")} sub={t("احفظه صورة أو اطبعه", "Save it as a picture or print it")} end={<Go />} href={report("month")} />
              <Row start={<Sq icon="رسالة" />} title={t("الرسائل", "Messages")} sub={t("راسل إدارة الحلقات", "Write to the school, in any language")} end={<Go />} onClick={openMessages} />
            </div>
            {next && <Leave key={`${s.id}${lang}`} s={s} next={next} name={name} en={en} />}
          </div>
        </div>
      </div>
    </div>
  );
}

const Heard = ({ title, rate, color, range }: { title: string; rate: string; color: string; range: string }) => <Row start={<Sq icon="تسميع" />} title={title} sub={range || undefined} end={<b style={{ color }}>{rate}</b>} />;

function Leave({ s, next, name, en }: { s: Student; next: Day; name: string; en: boolean }) {
  const [on, setOn] = useState(s.onLeave);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const day = en ? dateEn(next.date) : hijriWeekday(next.date);
  const flip = () =>
    start(async () => {
      const r = await setLeaveAction(s.id, !on).catch(() => ({ error: "تعذّر الإرسال، تأكد من الاتصال" }));
      setError(r.error ? (en ? "Could not send. Check your connection and try again." : r.error) : "");
      if (!r.error) setOn(!on);
    });
  return (
    <div>
      <button type="button" className={`btn w ${on ? "s" : "o"}`} disabled={pending} onClick={flip} aria-pressed={on}>
        <Icon name={on ? "صح" : "مستأذن"} size={22} />
        {en ? (on ? `Excused on ${day}. Tap to cancel` : `He will not come on ${day}`) : on ? `استأذنت له ${day}، اضغط للإلغاء` : `${name} لن يحضر ${day}`}
      </button>
      {error && <p className="mt-2 text-center text-danger">{error}</p>}
    </div>
  );
}
