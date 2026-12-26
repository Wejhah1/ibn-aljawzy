import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { buildReport } from "@/lib/reports";
import { isTrial } from "@/lib/trial";
import { MAJD } from "@/lib/trial-id";
import { getSmsState } from "@/lib/sms";
import { getWaState } from "@/lib/whatsapp-trial";
import { Go, Row, Section, Sq } from "@/components/id/ui";
import type { IconName } from "@/lib/id/icons";
import { hookKey, listWaNotes } from "@/lib/whatsapp-inbox";
import { CopyRow } from "./copy-row";
import { ConnectForm } from "./connect-form";
import { SmsForm } from "./sms-form";
import { SendRow, type ReportToSend } from "./send-buttons";

const STATE: Record<string, string> = { APPROVED: "معتمدة", PENDING: "تنتظر اعتماد Meta", REJECTED: "رفضتها Meta", PAUSED: "أوقفتها Meta مؤقتًا" };

export default async function WhatsappTrialPage() {
  if (!isTrial()) notFound();
  const db = await createClient();
  const { data: admin } = await db.rpc("is_admin");
  if (!admin)
    return (
      <main className="pad">
        <p className="wcard text-center">هذه الصفحة لمدير المجمع.</p>
      </main>
    );
  const wa = await getWaState();
  if (!wa.live)
    return (
      <main className="pad">
        <div className="mx-auto grid max-w-[560px] gap-5">
          {wa.problem && (
            <p role="alert" className="note" style={{ background: "var(--redl)", color: "var(--red)" }}>
              {wa.problem}
            </p>
          )}
          <ConnectForm phone={wa.phone ?? ""} connected={false} />
          <p className="note">لا تصل أي رسالة من هنا إلا إلى جوال التجربة. وبعد الربط يظهر طالب وهمي اسمه «مجد» في حلقة ابن باز، ولا يُضاف إلى بيانات الموقع الحقيقية.</p>
        </div>
      </main>
    );

  const [sms, week, month, exam, all] = await Promise.all([
    getSmsState(),
    buildReport(db, { scope: "student", kind: "week", id: MAJD }),
    buildReport(db, { scope: "student", kind: "month", id: MAJD }),
    buildReport(db, { scope: "student", kind: "exam", id: MAJD }),
    buildReport(db, { scope: "all", kind: "month" }),
  ]);
  const receiving = (await listWaNotes()).some((n) => n.wa === "in");
  const hook = `https://${(await headers()).get("host")}/api/whatsapp/hook/${hookKey()}`;
  const st = (n: string) => STATE[wa.templates[n]] ?? "غير موجودة عند Meta";
  const reports: [string, IconName, string, ReportToSend | null][] = [
    ["التقرير الأسبوعي", "تقرير", "weekly_report", week && { board: week.board, kind: "week", scope: "student" }],
    ["التقرير الشهري", "جدول", "monthly_report", month && { board: month.board, kind: "month", scope: "student" }],
    ["نتيجة الاختبار", "اختبار", "test_result", exam && { board: exam.board, kind: "exam", scope: "student" }],
    ["التقرير العام للمجمع", "المجمع", "admin_report", all && { board: all.board, kind: "month", scope: "all" }],
  ];
  const waiting = reports.some(([, , n]) => wa.templates[n] !== "APPROVED");
  const ends = wa.exp ? new Date(wa.exp * 1000).toLocaleTimeString("ar-SA-u-nu-latn", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Riyadh" }) : null;

  return (
    <main className="pad">
      <div className="two">
        <div className="grid content-start gap-[26px]">
          {waiting && (
            <p className="note">
              حتى تعتمد Meta النصوص: أرسل أي كلمة من جوال التجربة إلى الرقم <bdi dir="ltr">{wa.number}</bdi> في واتساب أولًا، فتُفتح لك 24 ساعة من التجربة.
            </p>
          )}
          <Section title="أرسل إلى جوال مجد">
            <div className="list">
              <SendRow start={<Sq icon="غائب" />} title="غياب اليوم" sub={st("absence")} text="absence" />
              {reports.map(([title, icon, name, report]) => (report ? <SendRow key={name} start={<Sq icon={icon} />} title={title} sub={st(name)} report={report} /> : <Row key={name} start={<Sq icon={icon} />} title={title} sub={name === "test_result" ? "تظهر بعد أن تسجّل درجة مجد في الاختبار" : "لا توجد أيام دراسة بعد"} />))}
              <SendRow start={<Sq icon="سجل" />} title="قبول التسجيل" sub={st("registration_accepted")} text="registration_accepted" />
            </div>
          </Section>
        </div>
        <div className="grid content-start gap-[26px]">
          <Section title="جرّبها من مكانها">
            <div className="list">
              <Row href="/teacher" start={<Sq icon="معلّم" />} title="سجّله غائبًا ثم أنهِ اليوم" sub="من شاشة المعلم، حلقة ابن باز" end={<Go />} />
              <Row href={`/admin/students/${MAJD}?tab=notes`} start={<Sq icon="رسالة" />} title="رُدّ على ولي أمر مجد" sub="راسل الرقم التجريبي من جوالك، فتظهر هنا" end={<Go />} />
              <Row href={`/admin/students/${MAJD}`} start={<Sq icon="طالب" />} title="ملف مجد" sub="طالب وهمي في التجربة فقط" end={<Go />} />
              <Row href={`/admin/reports/view?scope=student&id=${MAJD}&kind=week`} start={<Sq icon="تقرير" />} title="تقرير مجد" sub="وتحته زر الإرسال" end={<Go />} />
            </div>
          </Section>
          {!receiving && (
            <Section title="استقبال الردود">
              <div className="list">
                <CopyRow title="رابط الاستقبال" sub="الصقه في الخانة الأولى عند Meta، «عنوان URL»" value={hook} />
                <CopyRow title="كلمة التحقق" sub="الصقها في الخانة الثانية، «تحقق من الرمز»" value={hookKey()} />
              </div>
            </Section>
          )}
          <Section title="رمز التحقق برسالة نصية">
            <p className="mb-3 text-[15px]" style={{ color: "var(--soft)" }}>
              {sms.problem ?? (sms.connected ? `مربوط مع ${sms.by}${sms.balance === undefined ? "" : `، والرصيد ${sms.balance}`}` : "الرمز يصل في واتساب حتى تربط الرسائل النصية")}
            </p>
            <SmsForm connected={sms.connected} />
          </Section>
          <Section title="الربط">
            <p className="mb-3 text-[15px]" style={{ color: "var(--soft)" }}>
              مربوط بالرقم <bdi dir="ltr">{wa.number}</bdi>
              {ends ? `، وينتهي الرمز الساعة ${ends}` : "، برمز دائم"}
            </p>
            <ConnectForm phone={wa.phone ?? ""} connected />
          </Section>
        </div>
      </div>
    </main>
  );
}
