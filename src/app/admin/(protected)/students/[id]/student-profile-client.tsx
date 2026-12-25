"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ID_TYPE_LABELS } from "@/lib/student-import";
import { hijriDate, hijriDateTime, todayRiyadh } from "@/lib/date";
import { circleStyle, sortCircles } from "@/lib/id/circles";
import { levelOf, MEDALS } from "@/lib/id/levels";
import { balance, fmt, nJuz, nPoints } from "@/lib/id/words";
import { Art, circleVars, Go, Head, Icon, Medal, Row, Section, Sq, STATUS, STATUS_KEYS } from "@/components/id/ui";
import { Seg, Sheet } from "@/components/id/controls";
import { HeadTools } from "@/components/layout/head-tools";
import { StudentPlanSheet } from "@/components/students/plan-sheet";
import { owedText, planText, type Plan } from "@/lib/plan";
import { AwardSheet } from "@/components/points/award-sheet";
import { awardPointsAction, removePointTransactionsAction } from "../../points/actions";
import { grantMedalAction } from "../../achievements/actions";
import {
  deleteParentNoteAdminAction,
  deleteStudentAction,
  parentCodeAction,
  dropoutStudentAction,
  resolveStudentFlagAction,
  returnStudentAction,
  sendParentNoteAdminAction,
  setJuzAction,
  setStudentFlagAction,
  updateEnrollmentAction,
} from "../actions";
import { EditStudentModal, type Student } from "./edit-student-modal";

type One<T> = T | T[] | null;
const one = <T,>(v: One<T>): T | null => (Array.isArray(v) ? (v[0] ?? null) : v);

interface Enrollment {
  id: string;
  season_id: string;
  circle_id: string | null;
  group_id: string | null;
  status: string;
  total_points: number;
  seasons: One<{ name: string; status: string; start_date: string }>;
  circles: One<{ name: string }>;
  groups: One<{ name: string }>;
}
interface ParentNote {
  id: string;
  sender: string;
  message: string;
  created_at: string;
  /** وصلت من واتساب أو أُرسلت إليه */
  wa?: "in" | "sent" | "failed";
  /** نوع المرفق */
  mime?: string;
}
interface PointTransaction {
  id: string;
  points: number;
  source: string;
  reason: string | null;
  created_at: string;
  season_id: string;
  profiles: One<{ full_name: string }>;
}
interface StudentFlag {
  id: string;
  is_resolved: boolean;
  note: string | null;
  set_at: string;
  flags: One<{ name: string; severity: string }>;
}
interface Named {
  id: string;
  name: string;
}
type Tab = "sum" | "points" | "notes" | "data";
type Open = "plan" | "award" | "medal" | "flag" | "edit" | "out" | "delete" | null;

const NET = "تعذّر الاتصال، جرّب مرة أخرى";

/** ملف الطالب: ملخصه أولًا، وكل شيء آخر في قسمه */
export function StudentProfileClient(props: {
  juz: number | null;
  plan: Plan;
  owe: { h: number; m: number };
  unread: boolean;
  whatsapp: string;
  student: Student;
  enrollments: Enrollment[];
  attendanceBySeasonStatus: Record<string, Record<string, number>>;
  achievements: { season_id: string; achievements: One<{ name: string }> }[];
  badges: { season_id: string; badges: One<{ name: string }> }[];
  dropoutPeriods: { dropped_at: string; returned_at: string | null; reason: string | null }[];
  circles: Named[];
  groups: Named[];
  currentSeason: Named | null;
  allAchievements: (Named & { points_awarded: number })[];
  allBadges: Named[];
  allFlags: (Named & { severity: string })[];
  studentFlags: StudentFlag[];
  parentNotes: ParentNote[];
  /** حتى متى يصل ردنا إلى واتساب، 0 إن لم يراسلنا، null إن لم يُربط */
  waUntil: number | null;
  /** دخول ولي الأمر برمز */
  otp: boolean;
  pointTransactions: PointTransaction[];
}) {
  const { student, currentSeason } = props;
  const router = useRouter();
  const [tab, setTab] = useState<Tab>(props.unread ? "notes" : "sum");
  const [open, setOpen] = useState<Open>(null);
  const close = () => setOpen(null);
  const now = props.enrollments.find((e) => e.season_id === currentSeason?.id);
  const circle = one(now?.circles ?? null)?.name;
  const style = circleStyle(circle);
  const out = student.status === "dropped_out";
  const medals = [...props.achievements.map((a) => ({ s: a.season_id, name: one(a.achievements)?.name })), ...props.badges.map((b) => ({ s: b.season_id, name: one(b.badges)?.name }))].filter((m): m is { s: string; name: string } => !!m.name);
  const flags = props.studentFlags.filter((f) => !f.is_resolved);
  const points = now?.total_points ?? 0;
  const lv = levelOf(points);
  const att = props.attendanceBySeasonStatus[currentSeason?.id ?? ""] ?? {};

  return (
    <div className="flex flex-1 flex-col" style={circle ? circleVars(style) : undefined}>
      <Head title={student.full_name} sub={[circle ? style.short : "بلا حلقة", `رقم ${student.code}`].join("، ")} i={style.i} back="/admin/students" actions={<HeadTools search={false} />} />
      <main className="pad" style={{ maxWidth: 820 }}>
        {out && (
          <div className="note mb-3.5 flex items-center gap-3">
            <span className="flex-1">
              <b>هذا الطالب منقطع</b>، فلا يظهر في الحضور ولا النقاط.
            </span>
            <Act className="btn t" run={() => returnStudentAction(student.id)} done="عاد إلى المنتظمين">
              أعِده
            </Act>
          </div>
        )}
        <Seg
          label="أقسام الملف"
          value={tab}
          onChange={setTab}
          items={[["sum", "الملخص"], ["points", "النقاط"], ["notes", "الرسائل"], ["data", "بياناته"]] as const}
        />

        {tab === "sum" && (
          <div className="mt-4 grid grid-cols-[minmax(0,1fr)] gap-5">
            <div className="qk grid-cols-4!">
              {currentSeason && (
                <>
                  <button type="button" className="g" onClick={() => setOpen("award")}>
                    <Art k="COIN" w={36} />
                    نقاط
                  </button>
                  <button type="button" onClick={() => setOpen("medal")}>
                    <Icon name="ختمة" size={32} />
                    وسام
                  </button>
                </>
              )}
              <a href={props.whatsapp} target="_blank" rel="noopener noreferrer">
                <Icon name="رسالة" size={32} />
                واتساب
              </a>
              <a href={`tel:${student.guardian_phone}`}>
                <Icon name="اتصال" size={32} />
                اتصال
              </a>
            </div>
            <div className="list">
              <button type="button" className="li" onClick={() => setTab("points")}>
                <Art k="COIN" w={44} />
                <span className="x">
                  <b className="text-[19px]">{balance(points)}</b>
                  <small>{lv.left ? `المستوى ${lv.level}، وباقي ${nPoints(lv.left)} للتالي` : `المستوى ${lv.level}، وهو الأعلى`}</small>
                  <span className="pbar mt-1.5" style={{ height: 8 }}>
                    <i style={{ width: `${lv.pct}%`, background: "var(--gold)" }} />
                  </span>
                </span>
                <Go />
              </button>
              <Juz key={props.juz} id={student.id} first={props.juz} />
              <Row start={<Sq icon="تسميع" />} title="منهجه كل يوم" sub={planText(props.plan) || "لم يوضع بعد"} onClick={() => setOpen("plan")} end={<Go />} />
              {props.owe.h + props.owe.m > 0 && <Row start={<Sq icon="تنبيه" fg="var(--amb)" bg="var(--ambl)" />} title="عليه تعويض" sub={owedText(props.owe.h, props.owe.m)} onClick={() => setOpen("plan")} end={<Go />} />}
            </div>
            <Section
              title="حضوره هذا الموسم"
              link={
                <Link href={`/admin/absence-search?id=${student.id}`} prefetch={false} className="lnk">
                  الأيام
                </Link>
              }
            >
              <div className="grid grid-cols-4 gap-2">
                {STATUS_KEYS.map((k) => (
                  <div key={k} className="rounded-[18px] py-2.5 text-center text-[14px] leading-snug" style={{ background: STATUS[k].bg, color: STATUS[k].fg }}>
                    <b className="block text-[24px]">{att[k] ?? 0}</b>
                    {STATUS[k].label}
                  </div>
                ))}
              </div>
            </Section>
            {medals.length > 0 && (
              <Section title="أوسمته">
                <div className="grid grid-cols-[repeat(auto-fill,minmax(92px,1fr))] gap-2">
                  {medals.map((m, k) => (
                    <div key={k} className="rounded-[20px] bg-white px-1.5 py-3 text-center text-[13px] leading-snug font-bold">
                      <Medal name={m.name} w={62} />
                      {m.name}
                    </div>
                  ))}
                </div>
              </Section>
            )}
            {(flags.length > 0 || props.allFlags.length > 0) && (
              <Section
                title="المتابعة"
                link={
                  props.allFlags.length > 0 && (
                    <button type="button" className="lnk" onClick={() => setOpen("flag")}>
                      ضع علامة
                    </button>
                  )
                }
              >
                {flags.length ? (
                  <div className="list">
                    {flags.map((f) => (
                      <Row
                        key={f.id}
                        start={<Sq icon="علامة" fg="var(--red)" bg="var(--redl)" />}
                        title={one(f.flags)?.name}
                        sub={[f.note, hijriDate(f.set_at)].filter(Boolean).join("، ")}
                        end={
                          <Act className="lnk" run={() => resolveStudentFlagAction(f.id, student.id)} done="أُغلقت العلامة">
                            أغلقها
                          </Act>
                        }
                      />
                    ))}
                  </div>
                ) : (
                  <p className="wcard text-[15px]">لا علامات عليه الآن.</p>
                )}
              </Section>
            )}
            <div className="list">
              <Row start={<Sq icon="تقرير" />} title="تقريره" sub="الأسبوع والشهر" href={`/admin/reports/view?scope=student&id=${student.id}&kind=week`} end={<Go />} />
              <Row start={<Sq icon="بطاقة" />} title="بطاقته وشهاداته" href={`/admin/printing?tab=cards&student=${student.id}`} end={<Go />} />
            </div>
          </div>
        )}

        {tab === "points" && <PointsTab {...props} onAward={() => setOpen("award")} />}
        {tab === "notes" && <Notes studentId={student.id} notes={props.parentNotes} waUntil={props.waUntil} />}
        {tab === "data" && (
          <div className="mt-4 grid grid-cols-[minmax(0,1fr)] gap-5">
            {currentSeason && <Enroll studentId={student.id} seasonId={currentSeason.id} now={now} circles={sortCircles(props.circles)} groups={props.groups} />}
            <Section
              title="بياناته"
              link={
                <button type="button" className="lnk" onClick={() => setOpen("edit")}>
                  <Icon name="تعديل" size={18} />
                  عدّل
                </button>
              }
            >
              <div className="list">
                <Fact t="ولي الأمر" v={[student.guardian_name, student.guardian_relation].filter(Boolean).join("، ")} />
                <Fact t="جواله" v={<span dir="ltr">{student.guardian_phone}</span>} />
                <Fact t={(student.national_id && (ID_TYPE_LABELS as Record<string, string>)[student.id_type]) || "رقم الهوية"} v={student.national_id} />
                <Fact t="الجنسية" v={student.nationality} />
                <Fact t="تاريخ الميلاد" v={student.birth_date && hijriDate(student.birth_date)} />
                <Fact t="رقمه الشخصي" v={student.personal_number} />
                <Fact t="العنوان" v={student.address} />
                <Fact t="ملاحظات" v={student.notes} />
              </div>
            </Section>
            {props.otp && <ParentCode studentId={student.id} />}
            {props.dropoutPeriods.length > 0 && (
              <Section title="انقطاعاته">
                <div className="list">
                  {props.dropoutPeriods.map((d, k) => (
                    <Row key={k} title={`من ${hijriDate(d.dropped_at)}${d.returned_at ? ` إلى ${hijriDate(d.returned_at)}` : "، ولم يعد"}`} sub={d.reason ?? undefined} />
                  ))}
                </div>
              </Section>
            )}
            <div className="flex gap-2.5">
              {!out && (
                <button type="button" className="btn s flex-1" onClick={() => setOpen("out")}>
                  سجّل انقطاعه
                </button>
              )}
              <button type="button" className="btn r flex-1" onClick={() => setOpen("delete")}>
                احذف الطالب
              </button>
            </div>
          </div>
        )}
      </main>

      {open === "plan" && <StudentPlanSheet id={student.id} name={student.full_name} plan={props.plan} owe={props.owe} onClose={close} />}
      {open === "award" && (
        <AwardSheet
          who={student.full_name}
          onClose={close}
          onGive={async ({ points: v, reason }) => {
            close();
            const res = await awardPointsAction([student.id], v, reason).catch(() => ({ error: NET, transactionIds: [] as string[] }));
            if (res.error) return void toast.error("لم تُحفظ النقاط، جرّب مرة أخرى");
            router.refresh();
            toast.success(v < 0 ? `خُصم ${nPoints(v)}` : `أخذ ${nPoints(v)}`, {
              action: {
                label: "تراجع",
                onClick: async () => {
                  const r = await removePointTransactionsAction(res.transactionIds).catch(() => ({ error: NET }));
                  if (r.error) toast.error("تعذّر التراجع، جرّب مرة أخرى");
                  router.refresh();
                },
              },
            });
          }}
        />
      )}
      {open === "medal" && <MedalSheet studentId={student.id} achievements={props.allAchievements} badges={props.allBadges} onClose={close} />}
      {open === "flag" && currentSeason && (
        <Sheet label="ضع علامة" onClose={close}>
          <h2 className="mb-1">أي علامة؟</h2>
          <p className="mb-3">تراها الإدارة والمعلم فقط.</p>
          <div className="list">
            {props.allFlags.map((f) => (
              <Act key={f.id} className="li" run={() => setStudentFlagAction(student.id, currentSeason.id, f.id)} done="وُضعت العلامة" then={close}>
                <Sq icon="علامة" fg="var(--red)" bg="var(--redl)" />
                <b className="x">{f.name}</b>
              </Act>
            ))}
          </div>
        </Sheet>
      )}
      {open === "edit" && <EditStudentModal student={student} onClose={close} />}
      {(open === "out" || open === "delete") && <Leave kind={open} student={student} onClose={close} />}
    </div>
  );
}

/** لولي أمر لا يصله واتساب */
function ParentCode({ studentId }: { studentId: string }) {
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <>
      <button
        type="button"
        className="btn s w"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          const r = await parentCodeAction(studentId).catch(() => ({ error: NET, code: undefined }));
          setBusy(false);
          if (r.code) setCode(r.code);
          else toast.error(r.error ?? NET);
        }}
      >
        أعطِ ولي الأمر رمز دخول
      </button>
      {code && (
        <Sheet label="رمز دخول ولي الأمر" onClose={() => setCode("")}>
          <h2 className="mb-1">رمز دخول ولي الأمر</h2>
          <p>صالح ساعة، ولمرة واحدة. أعطه لولي الأمر وحده بعد أن تتأكد منه.</p>
          <p dir="ltr" className="my-5 text-center text-[44px] font-bold tabular-nums" style={{ letterSpacing: 8 }}>
            {code}
          </p>
        </Sheet>
      )}
    </>
  );
}

/** زر ينفّذ عملية في الخادم ثم يحدّث الصفحة */

function Act({ run, done, then, className, children }: { run: () => Promise<{ error?: string } | null | void>; done: string; then?: () => void; className: string; children: ReactNode }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <button
      type="button"
      className={className}
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        const r = await run().catch(() => ({ error: NET }));
        setBusy(false);
        if (r?.error) return void toast.error(r.error);
        toast.success(done);
        then?.();
        router.refresh();
      }}
    >
      {children}
    </button>
  );
}

const Fact = ({ t, v }: { t: string; v: ReactNode }) =>
  v ? (
    <div className="li" style={{ minHeight: 52 }}>
      <span className="w-[108px] flex-none text-[15px]" style={{ color: "var(--soft)" }}>
        {t}
      </span>
      <b className="x">{v}</b>
    </div>
  ) : null;

function Juz({ id, first }: { id: string; first: number | null }) {
  const [juz, setJuz] = useState(first);
  const [busy, setBusy] = useState(false);
  const step = async (d: number) => {
    const v = Math.max(0, Math.min(30, (juz ?? 0) + d));
    if (v === juz) return;
    const old = juz;
    setJuz(v);
    setBusy(true);
    const r = await setJuzAction(id, v).catch(() => ({ error: NET }));
    setBusy(false);
    if (r.error) {
      setJuz(old);
      toast.error(r.error);
    }
  };
  return (
    <div className="li">
      <Sq icon="حفظ" />
      <span className="x">
        <b>محفوظه</b>
        <small>{juz === null ? "لم يُسجَّل بعد" : juz >= 30 ? "ختم القرآن" : juz ? nJuz(juz) : "في جزئه الأول"}</small>
      </span>
      <button type="button" className="sb2" aria-label="أنقص جزءًا" disabled={busy || !juz} onClick={() => step(-1)}>
        −
      </button>
      <b className="w-7 text-center text-[21px]">{juz ?? 0}</b>
      <button type="button" className="sb2" aria-label="زد جزءًا" disabled={busy || juz === 30} onClick={() => step(1)}>
        +
      </button>
    </div>
  );
}

function PointsTab({ enrollments, pointTransactions, currentSeason, student, onAward }: { enrollments: Enrollment[]; pointTransactions: PointTransaction[]; currentSeason: Named | null; student: Student; onAward: () => void }) {
  const log = pointTransactions.filter((t) => t.season_id === currentSeason?.id);
  // موسم جُهّز ولم يبدأ ليس من المواسم السابقة
  const past = enrollments.filter((e) => e.season_id !== currentSeason?.id && (one(e.seasons)?.start_date ?? "") <= todayRiyadh());
  return (
    <div className="mt-4 grid grid-cols-[minmax(0,1fr)] gap-5">
      {currentSeason && student.status === "active" && (
        <button type="button" className="btn g w" onClick={onAward}>
          <Art k="COIN" w={26} />
          امنحه نقاطًا
        </button>
      )}
      {log.length ? (
        <div className="list">
          {log.map((t) => (
            <div key={t.id} className="li">
              <b className="w-[54px] text-center text-[20px]" dir="ltr" style={{ color: t.points < 0 ? "var(--red)" : "var(--leaf)" }}>
                {t.points > 0 ? "+" : ""}
                {t.points}
              </b>
              <span className="x">
                <b>{t.reason || (t.source === "auto_attendance" ? "حضور" : "بلا سبب")}</b>
                <small>{[t.source === "auto_attendance" ? "تلقائي" : one(t.profiles)?.full_name, hijriDateTime(t.created_at)].filter(Boolean).join("، ")}</small>
              </span>
              {t.source === "manual" && (
                <Act className="lnk" run={() => removePointTransactionsAction([t.id])} done="تراجعنا عن النقاط">
                  تراجع
                </Act>
              )}
            </div>
          ))}
        </div>
      ) : (
        <p className="wcard text-center">لم يأخذ نقاطًا بعد هذا الموسم.</p>
      )}
      {past.length > 0 && (
        <Section title="المواسم السابقة">
          <div className="list">
            {past.map((e) => (
              <Row key={e.id} href={`/admin/reports/view?scope=student&id=${student.id}&kind=month&season=${e.season_id}`} start={<Sq icon="جدول" />} title={one(e.seasons)?.name ?? ""} sub={one(e.circles) ? circleStyle(one(e.circles)!.name).short : "بلا حلقة"} end={<b>{fmt(e.total_points)}</b>} />
            ))}
          </div>
        </Section>
      )}
    </div>
  );
}

/** تُحدَّث المحادثة المفتوحة وحدها حين تصل رسالة من واتساب */
function useWaPulse(on: boolean) {
  const router = useRouter();
  useEffect(() => {
    if (!on) return;
    let last: string | null = null;
    const look = async () => {
      if (document.hidden) return;
      const r = await fetch("/api/whatsapp/pulse").then((x) => (x.ok ? x.json() : null)).catch(() => null);
      if (!r) return;
      if (last !== null && r.mark !== last) router.refresh();
      last = r.mark;
    };
    look();
    const t = setInterval(look, 6000);
    return () => clearInterval(t);
  }, [on, router]);
}

function Attachment({ id, mime }: { id: string; mime: string }) {
  const src = `/api/whatsapp/media/${id}`;
  if (mime.startsWith("audio/")) return <audio controls preload="none" src={src} className="my-1 w-[240px] max-w-full" />;
  // صورة من الخادم بصلاحية المستخدم، فلا تمر على محسّن الصور
  // eslint-disable-next-line @next/next/no-img-element
  const look = mime.startsWith("image/") ? <img src={src} alt="صورة من ولي الأمر" className="my-1 max-h-[320px] max-w-full rounded-xl" /> : <span className="font-bold underline">افتح المرفق</span>;
  return (
    <a href={src} target="_blank" rel="noreferrer" className="flex min-h-11 items-center">
      {look}
    </a>
  );
}

function Notes({ studentId, notes, waUntil }: { studentId: string; notes: ParentNote[]; waUntil: number | null }) {
  const router = useRouter();
  useWaPulse(waUntil !== null);
  const last = notes.at(-1)?.id;
  // تُفتح المحادثة على آخر رسالة، وتنزل إليها حين تصل
  useEffect(() => {
    if (last) window.scrollTo({ top: document.documentElement.scrollHeight });
  }, [last]);
  // المهلة تتغيّر مع الوقت والصفحة مفتوحة
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    tick();
    const t = setInterval(tick, 30_000);
    return () => clearInterval(t);
  }, [last]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const send = async () => {
    setBusy(true);
    const r = await sendParentNoteAdminAction(studentId, text.trim()).catch(() => ({ error: NET }));
    setBusy(false);
    if (r && "error" in r && r.error) return void toast.error(r.error);
    setText("");
    router.refresh();
  };
  return (
    <div className="mt-4">
      {notes.length === 0 && <p className="wcard text-center">لا رسائل بعد. ما تكتبه هنا يراه والده في بوابته.</p>}
      <div className="grid gap-2.5">
        {notes.map((n) => {
          const us = n.sender === "admin";
          return (
            <div key={n.id} className={`max-w-[86%] rounded-[20px] px-4 py-2.5 ${us ? "" : "justify-self-end"}`} style={us ? { background: "var(--c)", color: "#fff" } : { background: "#fff" }}>
              {n.mime && <Attachment id={n.id} mime={n.mime} />}
              <p className="whitespace-pre-line [overflow-wrap:anywhere]">{n.message}</p>
              <div className="flex items-center gap-3">
                <small className="flex-1">
                  {us ? "الإدارة" : "ولي الأمر"}
                  {n.wa && " في واتساب"}، {hijriDateTime(n.created_at)}
                  {n.wa === "failed" && <b className="block">لم تصل، أرسلها مرة أخرى</b>}
                </small>
                {us && !n.wa && (
                  <Act className="min-h-9 text-[13px] font-bold underline" run={() => deleteParentNoteAdminAction(n.id, studentId)} done="حُذفت الرسالة">
                    احذفها
                  </Act>
                )}
              </div>
            </div>
          );
        })}
      </div>
      {waUntil !== null && now !== null && (
        <p className="note mt-3.5">
          {waUntil > now
            ? `يصل ردك إلى واتساب حتى ${hijriDateTime(new Date(waUntil))}.`
            : `${waUntil ? "مضت 24 ساعة على آخر رسالة منه في واتساب" : "لم يراسلنا في واتساب بعد"}، فيظهر ردك في بوابته فقط.`}
        </p>
      )}
      <div className="footb">
        <input className="inp m-0! flex-1" style={{ width: 0 }} value={text} onChange={(e) => setText(e.target.value)} placeholder="اكتب لولي الأمر" aria-label="رسالة لولي الأمر" />
        <button type="button" className="btn flex-none!" disabled={!text.trim() || busy} onClick={send}>
          {busy ? "لحظة" : "أرسل"}
        </button>
      </div>
    </div>
  );
}

function Enroll({ studentId, seasonId, now, circles, groups }: { studentId: string; seasonId: string; now?: Enrollment; circles: Named[]; groups: Named[] }) {
  const router = useRouter();
  const [v, setV] = useState({ circle: now?.circle_id ?? "", group: now?.group_id ?? "" });
  const save = async (next: typeof v) => {
    const old = v;
    setV(next);
    const f = new FormData();
    f.set("student_id", studentId);
    f.set("season_id", seasonId);
    if (now) f.set("enrollment_id", now.id);
    f.set("circle_id", next.circle);
    f.set("group_id", next.group);
    const r = await updateEnrollmentAction(null, f).catch(() => ({ error: NET }));
    if (r && "error" in r && r.error) {
      setV(old);
      return void toast.error(r.error);
    }
    toast.success("حُفظ");
    router.refresh();
  };
  return (
    <div className="wcard grid gap-3 sm:grid-cols-2">
      <label className="fld">
        حلقته
        <select value={v.circle} onChange={(e) => save({ ...v, circle: e.target.value })}>
          <option value="">بلا حلقة</option>
          {circles.map((c) => (
            <option key={c.id} value={c.id}>
              {circleStyle(c.name).short}
            </option>
          ))}
        </select>
      </label>
      {groups.length > 0 && (
        <label className="fld">
          مجموعته
          <select value={v.group} onChange={(e) => save({ ...v, group: e.target.value })}>
            <option value="">بلا مجموعة</option>
            {groups.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name}
              </option>
            ))}
          </select>
        </label>
      )}
    </div>
  );
}

function MedalSheet({ studentId, achievements, badges, onClose }: { studentId: string; achievements: (Named & { points_awarded: number })[]; badges: Named[]; onClose: () => void }) {
  const has = new Map(achievements.map((a) => [a.name, a]));
  const list = [
    ...MEDALS.map((m) => ({ kind: "achievements" as const, id: has.get(m.name)?.id ?? null, name: m.name as string, points: has.get(m.name)?.points_awarded ?? m.points })),
    ...achievements.filter((a) => !MEDALS.some((m) => m.name === a.name)).map((a) => ({ kind: "achievements" as const, id: a.id as string | null, name: a.name, points: a.points_awarded })),
    ...badges.map((b) => ({ kind: "badges" as const, id: b.id as string | null, name: b.name, points: 0 })),
  ];
  return (
    <Sheet label="امنح وسامًا" onClose={onClose}>
      <h2 className="mb-3">أي وسام يستحق؟</h2>
      <div className="grid grid-cols-3 gap-2">
        {list.map((m) => (
          <Act key={m.kind + m.name} className="rounded-[20px] bg-white px-1.5 py-3 text-center text-[14px] leading-snug font-bold disabled:opacity-50" run={() => grantMedalAction(m, [studentId])} done={`مبارك! نال وسام «${m.name}»`} then={onClose}>
            <Medal name={m.name} w={68} />
            {m.name}
            {m.points > 0 && <small className="block font-medium">{nPoints(m.points)}</small>}
          </Act>
        ))}
      </div>
    </Sheet>
  );
}

function Leave({ kind, student, onClose }: { kind: "out" | "delete"; student: Student; onClose: () => void }) {
  const router = useRouter();
  const [reason, setReason] = useState("");
  const [sure, setSure] = useState(false);
  const [busy, setBusy] = useState(false);
  const del = kind === "delete";
  const run = async () => {
    setBusy(true);
    const r = await (del ? deleteStudentAction(student.id) : dropoutStudentAction(student.id, reason)).catch(() => ({ error: NET }));
    setBusy(false);
    if (r.error) return void toast.error(r.error);
    toast.success(del ? "حُذف الطالب" : "سُجّل الانقطاع");
    onClose();
    if (del) router.replace("/admin/students");
    else router.refresh();
  };
  return (
    <Sheet label={del ? "حذف الطالب" : "انقطاع الطالب"} onClose={onClose}>
      <h2 className="mb-2">{del ? `حذف ${student.full_name} نهائيًا؟` : `تسجيل انقطاع ${student.full_name}؟`}</h2>
      <p className="mb-4">{del ? "يُحذف حضوره ونقاطه وأوسمته معه، ولا يمكن التراجع." : "يخرج من الحضور والقوائم، وتستطيع إرجاعه من ملفه متى عاد."}</p>
      {del ? (
        <label className="mb-4 flex min-h-11 items-center gap-3 font-bold">
          <input type="checkbox" checked={sure} onChange={(e) => setSure(e.target.checked)} className="h-6 w-6 accent-[var(--red)]" />
          أفهم أن الحذف نهائي
        </label>
      ) : (
        <label className="fld mb-4">
          السبب، إن وُجد
          <input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={200} />
        </label>
      )}
      <div className="flex gap-2.5">
        <button type="button" className="btn s flex-1" onClick={onClose}>
          إلغاء
        </button>
        <button type="button" className="btn flex-1" style={{ background: "var(--red)" }} disabled={busy || (del && !sure)} onClick={run}>
          {busy ? "لحظة" : del ? "احذف" : "سجّل الانقطاع"}
        </button>
      </div>
    </Sheet>
  );
}
