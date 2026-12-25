"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { isActive, MENU, PRIMARY_NAV, type NavItem } from "@/lib/nav";
import { logoutAction } from "@/app/admin/login/actions";
import { Art, Icon } from "@/components/id/ui";

const ROLES: Record<string, string> = { admin: "مدير", supervisor: "مشرف", data_entry: "إدخال بيانات" };

export function Sidebar({ userName, userRole }: { userName: string; userRole: string }) {
  const pathname = usePathname();
  const link = (i: NavItem) => {
    const on = isActive(i.href, pathname);
    return (
      <Link
        key={i.href}
        href={i.href}
        prefetch={false}
        aria-current={on ? "page" : undefined}
        className={`flex min-h-[46px] items-center gap-3 rounded-[14px] px-3.5 py-1 ${on ? "font-bold" : "font-medium hover:bg-[#f7faf5]"}`}
        style={on ? { background: "var(--l)", color: "var(--c)" } : undefined}
      >
        <Icon name={i.icon} size={22} />
        {i.label}
      </Link>
    );
  };
  return (
    <aside className="hidden md:flex w-[264px] shrink-0 flex-col gap-0.5 bg-white border-l border-line h-screen sticky top-0 overflow-y-auto px-3.5 py-4 text-base text-ink [scrollbar-width:thin]">
      <Link href="/admin" className="block px-3 pb-4 pt-1">
        <Art k="horizontal-green" w={200} alt="مجمع الطرباق القرآني" />
      </Link>
      {PRIMARY_NAV.map(link)}
      {MENU.map((g) => (
        <div key={g.title} className="contents">
          <p className="px-3.5 pt-3.5 pb-1 text-[13px] font-bold text-ink-muted">{g.title}</p>
          {g.items.map(link)}
        </div>
      ))}
      <div className="mt-auto flex items-center gap-3 pt-4 px-1">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full font-bold" style={{ background: "var(--l)" }}>
          {userName.charAt(0)}
        </span>
        <span className="min-w-0 flex-1 leading-tight">
          <b className="block truncate text-[15px]">{userName}</b>
          <span className="text-[13px] text-ink-muted">{ROLES[userRole] ?? "عضو"}</span>
        </span>
        <form action={logoutAction}>
          <button type="submit" className="grid h-11 w-11 place-items-center rounded-[14px] hover:bg-danger-soft hover:text-danger" aria-label="تسجيل الخروج">
            <Icon name="خروج" size={20} />
          </button>
        </form>
      </div>
    </aside>
  );
}
