"use client";

import { usePathname } from "next/navigation";
import { Head } from "@/components/id/ui";
import { ALL_NAV, isActive } from "@/lib/nav";
import { HeadTools } from "./head-tools";

// صفحات ترسم رأسها بنفسها لأن فيه أكثر من العنوان
const OWN = ["/admin", "/admin/attendance", "/admin/points", "/admin/leaderboard", "/admin/exam", "/admin/registration"];
const OWN_PREFIX = ["/admin/reports/view", "/admin/leaderboard/"];
const EXTRA: [RegExp, string, string, string][] = [
  [/^\/admin\/students\/new/, "طالب جديد", "", "/admin/students"],
  [/^\/admin\/students\/.+/, "ملف الطالب", "", "/admin/students"],
  [/^\/admin\/reports\/print/, "التقرير الكلاسيكي", "الحضور والنقاط في جدول واحد", "/admin/reports"],
  [/^\/admin\/more/, "كل الأقسام", "", ""],
];

export function AutoHead() {
  const pathname = usePathname();
  if (OWN.includes(pathname) || OWN_PREFIX.some((p) => pathname.startsWith(p))) return null;
  const extra = EXTRA.find(([r]) => r.test(pathname));
  const item = ALL_NAV.filter((n) => isActive(n.href, pathname)).sort((a, b) => b.href.length - a.href.length)[0];
  return <Head title={extra?.[1] ?? item?.label ?? "الإدارة"} sub={extra ? extra[2] : item?.sub} back={extra?.[3] || undefined} actions={<HeadTools />} />;
}
