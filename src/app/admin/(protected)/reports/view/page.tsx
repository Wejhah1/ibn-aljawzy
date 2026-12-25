import { createClient } from "@/lib/supabase/server";
import { buildReport, type ReportKind, type ReportScope } from "@/lib/reports";
import { Head } from "@/components/id/ui";
import { SendReport } from "../../whatsapp/send-buttons";
import { isTrial } from "@/lib/trial";
import { MAJD } from "@/lib/trial-id";
import { ReportScreen } from "@/components/id/report-screen";

export default async function ReportViewPage({ searchParams }: PageProps<"/admin/reports/view">) {
  const q = await searchParams;
  const str = (v: unknown) => (typeof v === "string" ? v : undefined);
  const kind: ReportKind = q.kind === "month" || q.kind === "exam" ? q.kind : "week";
  const scope: ReportScope = q.scope === "student" || q.scope === "circle" ? q.scope : "all";
  const season = str(q.season);
  const report = await buildReport(await createClient(), { scope, kind, id: str(q.id), at: str(q.at), season });
  return (
    <>
      <Head title={scope === "student" ? "تقرير الطالب" : scope === "circle" ? "تقرير الحلقة" : "تقرير المجمع"} sub={report?.title} back={season ? `/admin/seasons/${season}` : kind === "exam" ? "/admin/exam" : "/admin/reports"} />
      <ReportScreen report={report} kind={kind} href={(n) => `/admin/reports/view?${new URLSearchParams({ scope, ...(str(q.id) ? { id: str(q.id)! } : {}), ...(season ? { season } : {}), ...n } as Record<string, string>)}`}
        extra={report && !season && isTrial() && scope !== "circle" && (scope === "all" || q.id === MAJD) && <SendReport board={report.board} kind={kind} scope={scope} at={str(q.at)} />}
      />
    </>
  );
}
