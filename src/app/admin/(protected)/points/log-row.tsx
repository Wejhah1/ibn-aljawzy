import type { ReactNode } from "react";
import type { PointLog } from "@/lib/roster";
import { hijriDateTime } from "@/lib/date";

/** حركة نقاط: كم، ولمن، ولماذا، ومن منحها، ومتى */
export function LogRow({ l, name, end }: { l: PointLog; name: string; end?: ReactNode }) {
  return (
    <div className="li">
      <b className="w-[54px] text-center text-[20px]" dir="ltr" style={{ color: l.points < 0 ? "var(--red)" : "var(--leaf)" }}>
        {l.points > 0 ? "+" : ""}
        {l.points}
      </b>
      <span className="x">
        <b>{name}</b>
        <small>{[l.reason, l.by, hijriDateTime(l.at)].filter(Boolean).join("، ")}</small>
      </span>
      {end}
    </div>
  );
}
