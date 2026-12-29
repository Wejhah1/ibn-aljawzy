import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { Sidebar } from "@/components/layout/sidebar";
import { BottomNav } from "@/components/layout/bottom-nav";
import { CommandPalette } from "@/components/search/command-palette";
import { AutoHead } from "@/components/layout/auto-head";
import { TrialStrip } from "@/components/layout/trial-strip";
import { getTeacherCircle } from "@/lib/teacher";
import { Toaster } from "@/components/ui/toaster";

// مؤقّتة لعمر الطلب الواحد فقط: تمنع تكرار استعلام profiles أكثر من مرة إذا استدعاه
// أكثر من مقطع (segment) خلال نفس التنقّل، لكنها لا تنجو بين الطلبات.
const getProfile = cache(async (supabase: Awaited<ReturnType<typeof createClient>>, userId: string) => {
  return supabase.from("profiles").select("full_name, role, is_active").eq("id", userId).maybeSingle();
});

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient();
  // proxy.ts already verified the session with the Supabase Auth server (network call) for
  // this request. Re-checking here with getUser() would add a second network round-trip on
  // every single admin navigation, which is the main cause of perceived lag. getSession() reads
  // the already-verified JWT from cookies locally, no network call.
  const {
    data: { session },
  } = await supabase.auth.getSession();
  const user = session?.user;

  if (!user) redirect("/admin/login");

  const [{ data: profile, error }, teacherCircle] = await Promise.all([getProfile(supabase, user.id), getTeacherCircle(supabase, user.id)]);

  // حساب موقوف: يقرأ ملفه وحده ولا يقرأ غيره، فيُقال له ذلك في شاشة المعلم بدل لوحة فارغة
  if (!profile?.is_active && !error && (await supabase.auth.getUser()).data.user) redirect("/teacher");
  // المعلم يدخل على شاشته هو، لا على لوحة الإدارة
  if (profile?.role !== "admin" && teacherCircle) redirect("/teacher");

  return (
    <div className="flex min-h-screen bg-surface">
      <div className="print:hidden contents">
        <Sidebar userName={profile?.full_name ?? user.email ?? "مستخدم"} userRole={profile?.role ?? "data_entry"} />
      </div>
      <div className="id-page has-nav pb-[calc(88px+env(safe-area-inset-bottom))] md:pb-0 print:p-0">
        <TrialStrip wa />
        <AutoHead />
        {children}
      </div>
      <div className="print:hidden contents">
        <BottomNav />
        <CommandPalette />
        <Toaster />
      </div>
    </div>
  );
}
