"use client";

import { useState, type ReactNode } from "react";
import { toast } from "sonner";
import type { Board } from "@/lib/id/boards";
import type { ReportKind } from "@/lib/reports";
import type { SendResult } from "@/lib/whatsapp-trial";
import { boardToPng } from "@/lib/id/board-image";
import { Icon, Row } from "@/components/id/ui";
import { sendReportAction, sendTextAction } from "./actions";

export interface ReportToSend {
  board: Board;
  kind: ReportKind;
  scope: "student" | "all";
  at?: string;
}
async function sendReport({ board, kind, scope, at }: ReportToSend) {
  // نصغّرها إن كبرت، فالحد في الطريق 4 ميجابايت
  let image = await boardToPng(board, board.w > 1300 ? 1 : 1.6);
  if (image.size > 3_500_000) image = await boardToPng(board, 1);
  const f = new FormData();
  f.set("image", image, "report.png");
  f.set("kind", kind);
  f.set("scope", scope);
  if (at) f.set("at", at);
  return sendReportAction(f);
}

function useSend() {
  const [state, setState] = useState<"" | "busy" | "done">("");
  const run = async (f: () => Promise<SendResult>) => {
    setState("busy");
    const r = await f().catch((): SendResult => ({ error: "تعذّر الإرسال، تأكد من الاتصال ثم جرّب مرة أخرى" }));
    if (r.error) toast.error(r.error, { duration: 8000 });
    else toast.success("قبل واتساب الرسالة", { description: r.note ?? "افتح واتساب في جوال التجربة", duration: 8000 });
    setState(r.error ? "" : "done");
  };
  return { state, run };
}

export function SendReport(props: ReportToSend) {
  const { state, run } = useSend();
  return (
    <button type="button" className="btn g w mt-2.5" disabled={state === "busy"} onClick={() => run(() => sendReport(props))}>
      <Icon name="إرسال" size={22} />
      {state === "busy" ? "لحظة" : state === "done" ? "أرسله مرة أخرى" : "أرسله إلى واتساب التجربة"}
    </button>
  );
}

export function SendRow({ start, title, sub, report, text }: { start: ReactNode; title: string; sub: string; report?: ReportToSend; text?: "absence" | "registration_accepted" }) {
  const { state, run } = useSend();
  return (
    <Row
      start={start}
      title={title}
      sub={sub}
      end={
        <button type="button" className={`btn t flex-none ${state === "done" ? "s" : ""}`} disabled={state === "busy"} aria-label={`أرسل ${title}`} onClick={() => run(() => (report ? sendReport(report) : sendTextAction(text!)))}>
          {state === "busy" ? "لحظة" : state === "done" ? "أُرسلت" : "أرسل"}
        </button>
      }
    />
  );
}
