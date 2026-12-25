import { createClient } from "@/lib/supabase/server";
import { getProgramInfo } from "@/lib/settings";
import { listDocs } from "@/lib/docs";
import { circleStyle, sortCircles } from "@/lib/id/circles";
import { SettingsClient } from "./settings-client";

export default async function SettingsPage() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  const { data: myProfile } = await supabase.from("profiles").select("role, full_name").eq("id", user!.id).single();

  const programInfo = await getProgramInfo(supabase);
  const { data: templates } = await supabase.from("whatsapp_templates").select("*").order("context");
  const { data: whatsappSettings } = await supabase
    .from("app_settings")
    .select("key, value")
    .eq("category", "whatsapp");
  const cloudApiEnabled = Boolean(whatsappSettings?.find((s) => s.key === "cloud_api_enabled")?.value);

  const { data: profiles } = await supabase.from("profiles").select("*").order("created_at");

  const { data: auditLog } = await supabase
    .from("audit_log")
    .select("id, action, entity_type, entity_id, created_at, metadata, profiles(full_name)")
    .order("created_at", { ascending: false })
    .limit(100);

  const [{ data: circles }, teachers] = await Promise.all([supabase.from("circles").select("id, name"), listDocs<{ circleId: string }>(supabase, "teacher")]);

  return (
    <SettingsClient
      circles={sortCircles(circles ?? []).map((c) => ({ id: c.id, name: circleStyle(c.name).short }))}
      teacherOf={Object.fromEntries(teachers.map((t) => [t.key, t.value.circleId]))}
      myRole={myProfile?.role ?? "data_entry"}
      programInfo={programInfo}
      templates={templates ?? []}
      cloudApiEnabled={cloudApiEnabled}
      profiles={profiles ?? []}
      auditLog={auditLog ?? []}
      currentUserId={user!.id}
    />
  );
}
