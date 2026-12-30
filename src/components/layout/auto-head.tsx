"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { Head } from "@/components/id/ui";
import { ALL_NAV, isActive } from "@/lib/nav";
import { HeadTools } from "./head-tools";

// صفحات ترسم رأسها بنفسها لأن فيه أكثر من العنوان
const OWN = ["/admin", "/admin/students", "/admin/attendance", "/admin/points", "/admin/leaderboard", "/admin/exam", "/admin/registration", "/admin/posts", "/admin/messages"];
const OWN_PREFIX = ["/admin/reports/view", "/admin/leaderboard/", "/admin/seasons/", "/admin/messages/"];
const EXTRA: [RegExp, string, string, string][] = [
  [/^\/admin\/students\/new/, "طالب جديد", "", "/admin/students"],
  [/^\/admin\/reports\/print/, "كشف الموسم", "حضور كل طالب وتسميعه ونقاطه", "/admin/reports"],
  [/^\/admin\/whatsapp/, "تجربة واتساب", "رسائل المجمع إلى جوالك أنت", "/admin"],
  [/^\/admin\/monthly-results/, "النتائج الشهرية", "رفعها من ملف ونشرها", "/admin/more"],
  [/^\/admin\/more/, "كل الأقسام", "", ""],
];

const own = (p: string) => OWN.includes(p) || OWN_PREFIX.some((x) => p.startsWith(x)) || (p.startsWith("/admin/students/") && p !== "/admin/students/new");

/** رأس مؤقت أثناء التحميل، للصفحات التي ترسم رأسها بنفسها */
export function WaitHead() {
  const pathname = usePathname();
  if (!own(pathname)) return null;
  const item = ALL_NAV.filter((n) => isActive(n.href, pathname)).sort((a, b) => b.href.length - a.href.length)[0];
  return <Head title={pathname.startsWith("/admin/students/") ? "ملف الطالب" : pathname.startsWith("/admin/messages/") ? "المحادثة" : pathname === "/admin" ? "السلام عليكم" : (item?.label ?? "")} sub={item?.sub || "\u00a0"} />;
}

export function AutoHead() {
  const pathname = usePathname();
  // صفحة فُتحت من موسم سابق ترجع إليه
  const season = useSearchParams().get("season");
  if (own(pathname)) return null;
  const extra = EXTRA.find(([r]) => r.test(pathname));
  const item = ALL_NAV.filter((n) => isActive(n.href, pathname)).sort((a, b) => b.href.length - a.href.length)[0];
  return <Head title={extra?.[1] ?? item?.label ?? "الإدارة"} sub={extra ? extra[2] : item?.sub} back={season ? `/admin/seasons/${season}` : extra?.[3] || undefined} actions={<HeadTools />} />;
}
