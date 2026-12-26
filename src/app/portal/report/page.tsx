import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { PARENT_COOKIE_NAME, verifyParentToken } from "@/lib/parent-session";
import { buildReport, type ReportKind } from "@/lib/reports";
import { Head } from "@/components/id/ui";
import { ReportScreen } from "@/components/id/report-screen";
import { TrialStrip } from "@/components/layout/trial-strip";
import { Toaster } from "@/components/ui/toaster";
import { LANG_COOKIE, langOf } from "@/lib/lang";
import { circleStyle, isMorning } from "@/lib/id/circles";
import { firstName } from "@/lib/id/words";

export default async function ParentReportPage({ searchParams }: PageProps<"/portal/report">) {
  const session = verifyParentToken((await cookies()).get(PARENT_COOKIE_NAME)?.value);
  if (!session) redirect("/portal/login");
  const q = await searchParams;
  const kind: ReportKind = q.kind === "month" || q.kind === "exam" ? q.kind : "week";
  const id = typeof q.student === "string" ? q.student : "";
  const at = typeof q.at === "string" ? q.at : undefined;
  const db = createAdminClient();
  // الأب يرى أبناءه فقط
  const { data: mine } = await db.from("students").select("id, full_name").eq("guardian_phone", session.phone);
  const son = mine?.find((s) => s.id === id);
  if (!son) redirect("/portal");
  const { data: e } = await db.from("student_season_enrollments").select("circles(name), seasons!inner(status)").eq("student_id", id).eq("seasons.status", "current").limit(1).maybeSingle();
  const circle = Array.isArray(e?.circles) ? e.circles[0] : e?.circles;
  const st = circleStyle(circle?.name);
  const report = await buildReport(db, { scope: "student", kind, id, at, onlyPublished: true });
  const en = isMorning(circle?.name) && langOf((await cookies()).get(LANG_COOKIE)?.value, (await headers()).get("accept-language")) === "en";
  return (
    <div dir={en ? "ltr" : undefined} lang={en ? "en" : undefined} className="id-page min-h-dvh" style={{ "--c": st.color, "--l": st.tint } as React.CSSProperties}>
      <TrialStrip />
      <Head title={en ? "Report" : `تقرير ${firstName(son.full_name)}`} sub={en ? firstName(son.full_name) : report?.title} i={st.i} back="/portal" />
      <ReportScreen en={en} report={report} kind={kind} href={(n) => `/portal/report?${new URLSearchParams({ student: id, ...n } as Record<string, string>)}`} />
      <Toaster />
    </div>
  );
}
