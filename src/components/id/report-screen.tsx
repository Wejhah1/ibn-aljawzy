import type { ReactNode } from "react";
import Link from "next/link";
import type { Report, ReportKind } from "@/lib/reports";
import { BoardActions, BoardView } from "./board";

/** الورقة وأزرارها والتنقل بين الفترات، للإدارة ولولي الأمر */
export function ReportScreen({ report, kind, href, extra, en }: { en?: boolean; report: Report | null; kind: ReportKind; href: (q: { kind?: ReportKind; at?: string }) => string; extra?: ReactNode }) {
  const tabs = [["week", en ? "Week" : "الأسبوع"], ["month", en ? "Month" : "الشهر"]] as const;
  return (
    <main className="pad">
      <div className={`mx-auto w-full ${report && report.board.w > report.board.h ? "max-w-[1100px]" : "max-w-[794px]"}`}>
        {kind !== "exam" && (
          <nav className="seg mb-4" aria-label={en ? "Period" : "الفترة"}>
            {tabs.map(([k, t]) => (
              <Link key={k} href={href({ kind: k })} replace aria-current={k === kind ? "page" : undefined} className="grid min-h-11 flex-1 place-items-center rounded-full text-[15px] font-medium aria-[current]:bg-white aria-[current]:font-bold">
                {t}
              </Link>
            ))}
          </nav>
        )}
        {report ? (
          <>
            <BoardView board={report.board} className="rounded-[14px] bg-white shadow-[0_0_0_1px_var(--line)]" />
            <BoardActions boards={[report.board]} name={report.title} en={en} className="mt-4" />
            {extra}
            {(report.prev || report.next) && (
              <div className="mt-3 flex justify-between">
                {report.prev ? (
                  <Link href={href({ kind, at: report.prev })} className="lnk">
                    {en ? `Previous ${kind}` : kind === "week" ? "الأسبوع السابق" : "الشهر السابق"}
                  </Link>
                ) : (
                  <span />
                )}
                {report.next && (
                  <Link href={href({ kind, at: report.next })} className="lnk">
                    {en ? `Next ${kind}` : kind === "week" ? "الأسبوع التالي" : "الشهر التالي"}
                  </Link>
                )}
              </div>
            )}
          </>
        ) : (
          <p className="wcard text-center">{en ? "Nothing to show yet. The report starts with the first class." : kind === "exam" ? "لم تُنشر نتيجة الاختبار بعد." : "لا يوجد ما يُعرض بعد. يظهر التقرير مع أول يوم دراسة."}</p>
        )}
      </div>
    </main>
  );
}
