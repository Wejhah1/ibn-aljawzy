"use client";

import { useEffect, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { Sheet } from "@/components/id/controls";
import { Go, Icon, Row, Sq } from "@/components/id/ui";
import { createClient } from "@/lib/supabase/client";
import { getUnreadParentNotesAction, markNotificationReadAction, type UnreadParentNote } from "./actions";
import { hijriDateTime } from "@/lib/date";

export function NotificationBell() {
  const [notes, setNotes] = useState<UnreadParentNote[]>([]);
  const [open, setOpen] = useState(false);
  const [flash, setFlash] = useState(false);
  const router = useRouter();

  const load = async () => {
    setNotes(await getUnreadParentNotesAction());
  };

  useEffect(() => {
    load();
  }, []);

  // إشعار فوري: أي رسالة جديدة من ولي أمر تظهر هنا مباشرة بدون تحديث الصفحة
  useEffect(() => {
    const supabase = createClient();
    let cancelled = false;
    let channel: ReturnType<typeof supabase.channel> | null = null;

    (async () => {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (cancelled) return;
      if (session) supabase.realtime.setAuth(session.access_token);

      channel = supabase
        // اسم فريد لكل تحميل للمكوّن: تفادي تعارض React StrictMode (التركيب المزدوج في
        // وضع التطوير) الذي يعيد استخدام قناة سابقة لم يكتمل إلغاء اشتراكها بعد.
        .channel(`parent-notes-notifications-${crypto.randomUUID()}`)
        .on(
          "postgres_changes",
          { event: "INSERT", schema: "public", table: "parent_notes", filter: "sender=eq.parent" },
          () => {
            load();
            setFlash(true);
            setTimeout(() => setFlash(false), 2000);
          }
        )
        .subscribe();
    })();

    return () => {
      cancelled = true;
      if (channel) supabase.removeChannel(channel);
    };
  }, []);

  const openNote = async (note: UnreadParentNote) => {
    setNotes((prev) => prev.filter((n) => n.id !== note.id));
    setOpen(false);
    markNotificationReadAction(note.id);
    router.push(`/admin/students/${note.studentId}`);
  };

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={`ib ${flash ? "animate-pulse" : ""}`} style={{ "--a": "var(--gold)" } as CSSProperties} aria-label={notes.length ? `الإشعارات، ${notes.length} لم تُقرأ` : "الإشعارات"}>
        <Icon name="تنبيه" size={23} />
        {notes.length > 0 && (
          <span className="absolute -top-1 -left-1 flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-[11px] font-bold" style={{ background: "var(--gold)", color: "var(--deep)" }}>
            {notes.length > 9 ? "9+" : notes.length}
          </span>
        )}
      </button>
      {open &&
        createPortal(
          <Sheet label="رسائل أولياء الأمور" onClose={() => setOpen(false)}>
            <h2 className="mb-3">رسائل أولياء الأمور</h2>
            {notes.length === 0 ? (
              <p className="wcard text-center">لا رسائل جديدة.</p>
            ) : (
              <div className="list">
                {notes.map((n) => (
                  <Row key={n.id} start={<Sq icon="رسالة" />} title={n.studentName} sub={`${n.message}، ${hijriDateTime(n.createdAt)}`} end={<Go />} onClick={() => openNote(n)} />
                ))}
              </div>
            )}
          </Sheet>,
          document.body
        )}
    </>
  );
}
