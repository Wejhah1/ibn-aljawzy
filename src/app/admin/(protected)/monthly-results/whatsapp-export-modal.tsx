"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Modal } from "@/components/ui/modal";
import { LottieLoader } from "@/components/ui/lottie-loader";
import { BoardView, shareBoard } from "@/components/id/board";
import { Icon } from "@/components/id/ui";
import type { Board } from "@/lib/id/boards";
import { examBoard } from "@/lib/id/list-boards";
import { hijriDate } from "@/lib/date";
import { getPeriodResultsForExportAction } from "./actions";

/** صورة نتائج لكل حلقة، لتُرسل في مجموعتها */
export function WhatsappExportModal({ seasonId, periodLabel, onClose }: { seasonId: string; periodLabel: string; onClose: () => void }) {
  const [boards, setBoards] = useState<{ circle: string; board: Board }[] | null>(null);
  const [busy, setBusy] = useState("");
  useEffect(() => {
    let on = true;
    getPeriodResultsForExportAction(seasonId, periodLabel).then((r) => {
      if (on) setBoards(r.groups.map((g) => ({ circle: g.circleName, board: examBoard({ circle: g.circleName, period: periodLabel, date: r.examDate ? hijriDate(r.examDate) : "", students: g.students }) })));
    });
    return () => {
      on = false;
    };
  }, [seasonId, periodLabel]);

  const save = async (key: string, list: { circle: string; board: Board }[]) => {
    setBusy(key);
    try {
      for (const { circle, board } of list) await shareBoard(board, `نتائج ${periodLabel} ${circle}`);
    } catch {
      toast.error("تعذّر تجهيز الصورة، جرّب مرة أخرى");
    }
    setBusy("");
  };

  return (
    <Modal title="صور النتائج" onClose={onClose}>
      {!boards ? (
        <div className="flex justify-center py-(--space-8)">
          <LottieLoader size={80} label="لحظة" />
        </div>
      ) : boards.length === 0 ? (
        <p className="py-(--space-4) text-center">لا نتائج لهذه الفترة.</p>
      ) : (
        <div className="grid gap-7">
          {boards.length > 1 && (
            <button type="button" className="btn s pointer-coarse:hidden" disabled={!!busy} onClick={() => save("all", boards)}>
              <Icon name="تنزيل" size={22} />
              {busy === "all" ? "لحظة" : "احفظ كل الصور"}
            </button>
          )}
          {boards.map(({ circle, board }) => (
            <div key={circle} className="grid gap-3">
              <BoardView board={board} className="rounded-[10px] shadow-[0_0_0_1px_var(--line)]" />
              <button type="button" className="btn" disabled={!!busy} onClick={() => save(circle, [{ circle, board }])}>
                <Icon name="تنزيل" size={22} />
                {busy === circle ? "لحظة" : `احفظ صورة ${circle}`}
              </button>
            </div>
          ))}
        </div>
      )}
    </Modal>
  );
}
