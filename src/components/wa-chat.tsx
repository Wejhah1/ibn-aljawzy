"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/** تُحدَّث المحادثة المفتوحة وحدها حين تصل رسالة، عند الإدارة وولي الأمر */
export function useWaPulse(on: boolean) {
  const router = useRouter();
  useEffect(() => {
    if (!on) return;
    let last: string | null = null;
    const look = async () => {
      if (document.hidden) return;
      const r = await fetch("/api/whatsapp/pulse").then((x) => (x.ok ? x.json() : null)).catch(() => null);
      if (!r) return;
      if (last !== null && r.mark !== last) router.refresh();
      last = r.mark;
    };
    look();
    const t = setInterval(look, 6000);
    // العائد من واتساب يرى رسالته دون انتظار
    document.addEventListener("visibilitychange", look);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", look);
    };
  }, [on, router]);
}

export function Attachment({ id, mime }: { id: string; mime: string }) {
  const src = `/api/whatsapp/media/${id}`;
  if (mime.startsWith("audio/")) return <audio controls preload="none" src={src} className="my-1 w-[240px] max-w-full" />;
  // صورة من الخادم بصلاحية المستخدم، فلا تمر على محسّن الصور
  // eslint-disable-next-line @next/next/no-img-element
  const look = mime.startsWith("image/") ? <img src={src} alt="صورة مرفقة" className="my-1 max-h-[320px] max-w-full rounded-xl" /> : <span className="font-bold underline">افتح المرفق</span>;
  return (
    <a href={src} target="_blank" rel="noreferrer" className="flex min-h-11 items-center">
      {look}
    </a>
  );
}
