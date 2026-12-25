import { createAdminClient } from "@/lib/supabase/admin";
import { LoginShell } from "@/components/id/login-shell";
import { LoginForm } from "./login-form";

export const dynamic = "force-dynamic";

export default async function LoginPage({ searchParams }: PageProps<"/admin/login">) {
  const teacher = (await searchParams).as === "teacher";
  const { count, error } = await createAdminClient().from("profiles").select("id", { count: "exact", head: true });
  return (
    <LoginShell tab={teacher ? "teacher" : "admin"}>
      <LoginForm hasNoAccounts={!error && count === 0} teacher={teacher} />
    </LoginShell>
  );
}
