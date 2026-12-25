"use client";

import { useEffect, useMemo, useState } from "react";
import { Modal } from "@/components/ui/modal";
import { LottieLoader } from "@/components/ui/lottie-loader";
import { BoardActions, BoardView } from "@/components/id/board";
import { rosterSheets } from "@/lib/id/list-boards";
import { getRosterAction } from "./actions";

/** ورقة أسماء الحلقة أو المجموعة، تُطبع أو تُحفظ صورة */
export function RosterPosterModal({ kind, id, name, leaderName, onClose }: { kind: "circle" | "group"; id: string; name: string; leaderName: string | null; onClose: () => void }) {
  const [students, setStudents] = useState<{ full_name: string; code: string }[] | null>(null);
  useEffect(() => {
    getRosterAction(kind, id).then((r) => setStudents(r.students));
  }, [kind, id]);
  const boards = useMemo(() => (students?.length ? rosterSheets({ kind, name, leader: leaderName, students }) : []), [students, kind, name, leaderName]);

  return (
    <Modal title="أسماء الطلاب" onClose={onClose}>
      {students === null ? (
        <div className="flex justify-center py-(--space-8)">
          <LottieLoader size={80} />
        </div>
      ) : boards.length === 0 ? (
        <p className="py-(--space-4) text-center">لا طلاب هنا بعد.</p>
      ) : (
        <div className="grid gap-4">
          {boards.map((b, k) => (
            <BoardView key={k} board={b} className="rounded-[10px] shadow-[0_0_0_1px_var(--line)]" />
          ))}
          <BoardActions boards={boards} name={`أسماء ${name}`} />
        </div>
      )}
    </Modal>
  );
}
