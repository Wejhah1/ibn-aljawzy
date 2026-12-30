"use client";

import { useEffect, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { usePathname, useRouter } from "next/navigation";
import { Sheet } from "@/components/id/controls";
import { Go, Icon, Row, Sq } from "@/components/id/ui";
import type { RealtimeChannel, SupabaseClient } from "@supabase/supabase-js";
import { getUnreadParentNotesAction, markNotificationReadAction, type UnreadParentNote } from "./actions";
import { hijriDateTime } from "@/lib/date";

// يبقى بين الصفحات حتى لا نسأل الخادم عنه في كل انتقال
let kept: { at: number; notes: UnreadParentNote[] } | null = null;

export function NotificationBell() {
  const [notes, setNotes] = useState<UnreadParentNote[]>(() => kept?.notes ?? []);
  const [open, setOpen] = useState(false);
  const [flash, setFlash] = useState(false);
  const router = useRouter();
  // في صفحات الرسائل تُقرأ الرسائل، فلا نكتفي بالعدد المحفوظ
  const reading = usePathname().startsWith("/admin/messages");

  const load = async () => {
    const fresh = await getUnreadParentNotesAction();
    kept = { at: Date.now(), notes: fresh };
    setNotes(fresh);
  };

  useEffect(() => {
    if (reading || !kept || Date.now() - kept.at > 60_000) load();
  }, [reading]);

  // إشعار فوري: أي رسالة جديدة من ولي أمر تظهر هنا مباشرة بدون تحديث الصفحة
  useEffect(() => {
    let cancelled = false;
    let supabase: SupabaseClient | null = null;
    let channel: RealtimeChannel | null = null;

    (async () => {
      await new Promise((r) => setTimeout(r, 1500));
      if (cancelled) return;
      supabase = (await import("@/lib/supabase/client")).createClient();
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
            // صفحة الرسائل المفتوحة تُظهرها فورًا، والمحادثة المفتوحة تجعلها مقروءة قبل العدّ
            if (window.location.pathname.startsWith("/admin/messages")) {
              router.refresh();
              setTimeout(load, 1500);
            } else load();
            setFlash(true);
            setTimeout(() => setFlash(false), 2000);
          }
        )
        .subscribe();
    })();

    return () => {
      cancelled = true;
      if (supabase && channel) supabase.removeChannel(channel);
    };
  }, [router]);

  const openNote = async (note: UnreadParentNote) => {
    setNotes((prev) => prev.filter((n) => n.id !== note.id));
    if (kept) kept = { ...kept, notes: kept.notes.filter((n) => n.id !== note.id) };
    setOpen(false);
    markNotificationReadAction(note.id);
    router.push(`/admin/messages/${note.studentId}`);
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
            {!reading && (
              <button
                type="button"
                className="btn s w mt-3"
                onClick={() => {
                  setOpen(false);
                  router.push("/admin/messages");
                }}
              >
                كل الرسائل
              </button>
            )}
          </Sheet>,
          document.body
        )}
    </>
  );
}
