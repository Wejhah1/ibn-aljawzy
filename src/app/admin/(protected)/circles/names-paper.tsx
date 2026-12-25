"use client";

import { useEffect, useMemo, useState } from "react";
import { BoardActions, BoardView } from "@/components/id/board";
import { rosterSheets } from "@/lib/id/list-boards";
import { getRosterAction } from "./actions";

/** ورقة أسماء الحلقة أو المجموعة، تُطبع أو تُحفظ صورة */
export function NamesPaper({ kind, id, name, leader }: { kind: "circle" | "group"; id: string; name: string; leader: string | null }) {
  const [students, setStudents] = useState<{ full_name: string; code: string }[] | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    getRosterAction(kind, id).then(
      (r) => setStudents(r.students),
      () => setFailed(true)
    );
  }, [kind, id]);
  const boards = useMemo(() => (students?.length ? rosterSheets({ kind, name, leader, students }) : []), [students, kind, name, leader]);
  if (!boards.length) return <p className="wcard mt-3 text-center">{failed ? "تعذّر الاتصال، أغلقها وافتحها مرة أخرى." : students ? "لا طلاب هنا بعد." : "لحظة"}</p>;
  return (
    <div className="mt-3 grid gap-4">
      {boards.map((b, k) => (
        <BoardView key={k} board={b} className="rounded-[10px] shadow-[0_0_0_1px_var(--line)]" />
      ))}
      <BoardActions boards={boards} name={`أسماء ${name}`} />
    </div>
  );
}
