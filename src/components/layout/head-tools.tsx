"use client";

import type { CSSProperties } from "react";
import { Icon } from "@/components/id/ui";
import { NotificationBell } from "@/components/notifications/notification-bell";
import { openCommandPalette } from "@/components/search/command-palette";

/** البحث والإشعارات في رأس كل صفحة إدارة */
export function HeadTools({ search = true }: { search?: boolean }) {
  return (
    <>
      {search && (
        <button type="button" className="ib" onClick={openCommandPalette} aria-label="بحث عن طالب" style={{ "--a": "var(--gold)" } as CSSProperties}>
          <Icon name="بحث" size={23} />
        </button>
      )}
      <NotificationBell />
    </>
  );
}

export function SearchBar() {
  return (
    <button type="button" className="hs" onClick={openCommandPalette}>
      <Icon name="بحث" size={22} />
      ابحث عن طالب باسمه أو رقمه
    </button>
  );
}
