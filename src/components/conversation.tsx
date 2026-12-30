"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Act } from "@/components/id/act";
import { Attachment, useWaPulse } from "@/components/wa-chat";
import { hijriDateTime } from "@/lib/date";
import { deleteParentNoteAdminAction, sendParentNoteAdminAction } from "@/app/admin/(protected)/students/actions";

export interface ParentNote {
  id: string;
  sender: string;
  message: string;
  created_at: string;
  /** وصلت من واتساب أو أُرسلت إليه */
  wa?: "in" | "sent" | "failed";
  /** نوع المرفق */
  mime?: string;
}

const NET = "تعذّر الاتصال، جرّب مرة أخرى";

/** محادثة الإدارة مع ولي أمر الطالب، في صفحة الرسائل وفي ملف الطالب */
export function Conversation({ studentId, notes, waUntil }: { studentId: string; notes: ParentNote[]; waUntil: number | null }) {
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
  // نرد عليه حيث كتب آخر رسالة، إلا إن اختارت الإدارة غير ذلك لهذا الرد
  const [chosen, setChosen] = useState<"wa" | "portal" | null>(null);
  const open = waUntil !== null && now !== null && waUntil > now;
  const theirs = notes.findLast((n) => n.sender === "parent")?.wa ? "wa" : "portal";
  const via = open ? (chosen ?? theirs) : "portal";
  const send = async () => {
    setBusy(true);
    const r = await sendParentNoteAdminAction(studentId, text.trim(), via).catch((): { error: string; late?: boolean } => ({ error: NET }));
    setBusy(false);
    if (r.error) return void toast.error(r.error);
    if (r.late) toast("انتهت مهلة واتساب، فوصل ردك في البوابة");
    setChosen(null);
    setText("");
    router.refresh();
  };
  return (
    <>
      {notes.length === 0 && <p className="wcard text-center">لا رسائل بعد. ما تكتبه هنا يراه والده في بوابته.</p>}
      <div className="grid flex-1 content-start gap-2.5">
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
        <div className="note mt-3.5 flex flex-wrap items-center gap-x-3">
          <span>
            {!open && theirs === "wa" && "مضت 24 ساعة على آخر رسالة منه في واتساب، "}
            سيصله ردك في <b>{via === "wa" ? "واتساب" : "البوابة"}</b>
          </span>
          {open && (
            <button type="button" className="min-h-11 font-bold underline" onClick={() => setChosen(via === "wa" ? "portal" : "wa")}>
              {via === "wa" ? "أرسله في البوابة بدلًا منه" : "أرسله في واتساب بدلًا منها"}
            </button>
          )}
        </div>
      )}
      <div className="footb">
        <input className="inp m-0! flex-1" style={{ width: 0 }} value={text} onChange={(e) => setText(e.target.value)} placeholder={waUntil === null ? "اكتب لولي الأمر" : via === "wa" ? "رد في واتساب" : "رد في البوابة"} aria-label="رسالة لولي الأمر" />
        <button type="button" className="btn flex-none!" disabled={!text.trim() || busy} onClick={send}>
          {busy ? "لحظة" : "أرسل"}
        </button>
      </div>
    </>
  );
}
