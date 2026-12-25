"use client";

import { useState } from "react";
import { Icon } from "@/components/id/ui";

export function ShareLink({ title }: { title: string }) {
  const [done, setDone] = useState(false);
  const share = async () => {
    if (navigator.share) {
      await navigator.share({ title, url: location.href }).catch(() => {});
      return;
    }
    await navigator.clipboard.writeText(location.href);
    setDone(true);
  };
  return (
    <button type="button" className="btn s w mt-6" onClick={share}>
      <Icon name="إرسال" size={20} />
      {done ? "نُسخ رابط الخبر" : "شارك الخبر"}
    </button>
  );
}
