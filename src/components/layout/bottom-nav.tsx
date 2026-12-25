"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon } from "@/components/id/ui";
import { isActive } from "@/lib/nav";
import type { IconName } from "@/lib/id/icons";

const ITEMS: { href: string; label: string; icon: IconName; mid?: boolean }[] = [
  { href: "/admin", label: "الرئيسية", icon: "بيت" },
  { href: "/admin/attendance", label: "الحضور", icon: "حاضر" },
  { href: "/admin/quick-ops", label: "المسح", icon: "باركود", mid: true },
  { href: "/admin/points", label: "النقاط", icon: "تكريم" },
  { href: "/admin/more", label: "المزيد", icon: "المزيد" },
];

export function BottomNav() {
  const pathname = usePathname();
  const known = ITEMS.some((i) => isActive(i.href, pathname));
  return (
    <nav className="navb md-hide grid-cols-5" aria-label="التنقل">
      {ITEMS.map((i) => {
        const on = isActive(i.href, pathname) || (!known && i.href === "/admin/more");
        return (
          <Link key={i.href} href={i.href} prefetch={false} className={i.mid ? "mid" : undefined} aria-current={on ? "page" : undefined}>
            <span>
              <Icon name={i.icon} size={i.mid ? 30 : 26} />
            </span>
            {i.label}
          </Link>
        );
      })}
    </nav>
  );
}
