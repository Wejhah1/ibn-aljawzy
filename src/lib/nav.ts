import type { IconName } from "@/lib/id/icons";

export interface NavItem {
  href: string;
  label: string;
  sub: string;
  icon: IconName;
}

/** العمل اليومي: ثابت في أعلى القائمة الجانبية */
export const PRIMARY_NAV: NavItem[] = [
  { href: "/admin", label: "الرئيسية", sub: "", icon: "بيت" },
  { href: "/admin/quick-ops", label: "مسح البطاقات", sub: "حضور ونقاط بالباركود", icon: "باركود" },
  { href: "/admin/attendance", label: "الحضور", sub: "كشف اليوم", icon: "حاضر" },
  { href: "/admin/points", label: "النقاط", sub: "منح وخصم وسجل", icon: "تكريم" },
];

export const MENU: { title: string; items: NavItem[] }[] = [
  {
    title: "التكريم",
    items: [
      { href: "/admin/printing", label: "الشهادات والبطاقات", sub: "شاهد الورقة ثم اطبعها", icon: "طباعة" },
      { href: "/admin/achievements", label: "الأوسمة والعلامات", sub: "امنح وسامًا", icon: "ختمة" },
      { href: "/admin/leaderboard", label: "لوحة الصدارة", sub: "شاشة المسجد، والورقة", icon: "تكبير" },
    ],
  },
  {
    title: "الطلاب",
    items: [
      { href: "/admin/messages", label: "الرسائل", sub: "محادثات أولياء الأمور", icon: "رسالة" },
      { href: "/admin/students", label: "الطلاب", sub: "الملفات والبيانات", icon: "طالب" },
      { href: "/admin/plan", label: "المنهج والتعويض", sub: "كم وجهًا على كل طالب", icon: "حفظ" },
      { href: "/admin/circles", label: "الحلقات والمجموعات", sub: "بياناتها والدراسة عن بعد", icon: "حلقة" },
      { href: "/admin/absence-search", label: "متابعة الغياب", sub: "من غاب كثيرًا", icon: "غائب" },
      { href: "/admin/registration", label: "التسجيل بالرابط", sub: "افتحه وأغلقه متى شئت", icon: "سجل" },
    ],
  },
  {
    title: "الاختبار والتقارير",
    items: [
      { href: "/admin/exam", label: "الاختبار الشهري", sub: "اليوم والنتائج", icon: "اختبار" },
      { href: "/admin/reports", label: "التقارير", sub: "الطالب والحلقة والمجمع", icon: "تقرير" },
    ],
  },
  {
    title: "الموقع والإعدادات",
    items: [
      { href: "/admin/teachers", label: "حسابات المعلمين", sub: "حساب لمعلم كل حلقة", icon: "قفل" },
      { href: "/teacher", label: "شاشة المعلم", sub: "كما يراها المعلم", icon: "معلّم" },
      { href: "/admin/posts", label: "المنشورات", sub: "آيات وأحاديث وإعلانات جاهزة", icon: "تقرير" },
      { href: "/admin/frames", label: "إطارات الصور", sub: "صور الحلقات بهويتكم", icon: "صورة" },
      { href: "/admin/seasons", label: "المواسم والإجازات", sub: "تقويم الدراسة", icon: "جدول" },
      { href: "/admin/import", label: "استيراد من Excel", sub: "طلاب جدد أو تحديث", icon: "رفع" },
      { href: "/admin/content", label: "الأخبار", sub: "ونص الصفحة الرئيسية", icon: "خبر" },
      { href: "/admin/settings", label: "الإعدادات", sub: "بيانات المجمع والرسائل والحسابات", icon: "إعدادات" },
    ],
  },
];

export const ALL_NAV = [...PRIMARY_NAV, ...MENU.flatMap((g) => g.items)];

export const isActive = (href: string, pathname: string) =>
  href === "/admin" ? pathname === "/admin" : pathname === href || pathname.startsWith(href + "/");
