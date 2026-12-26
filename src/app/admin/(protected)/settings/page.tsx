import { createClient } from "@/lib/supabase/server";
import { usernames } from "@/lib/accounts";
import { getProgramInfo } from "@/lib/settings";
import { listDocs } from "@/lib/docs";
import { isTrial } from "@/lib/trial";
import { DEFAULT_WHATSAPP_TEMPLATES } from "@/lib/whatsapp";
import { MESSAGES, toArabic, type MessageKey } from "./messages";
import { SettingsClient } from "./settings-client";

export default async function SettingsPage() {
  const db = await createClient();
  const [{ data: auth }, { data: admin }, info, { data: templates }] = await Promise.all([db.auth.getUser(), db.rpc("is_admin"), getProgramInfo(db), db.from("whatsapp_templates").select("context, body")]);
  const me = auth.user!;
  const [{ data: profiles }, teachers, login] = admin
    ? await Promise.all([db.from("profiles").select("id, full_name, role, is_active").order("created_at"), listDocs(db, "teacher"), usernames()])
    : [{ data: [] }, [], new Map<string, string>()];
  const teach = new Set(teachers.map((t) => t.key));
  const text = (k: MessageKey) => toArabic(templates?.find((t) => t.context === MESSAGES[k].contexts[0])?.body ?? DEFAULT_WHATSAPP_TEMPLATES[MESSAGES[k].contexts[0]]);
  return (
    <SettingsClient
      trial={isTrial()}
      isAdmin={admin === true}
      info={{ mosque_name: info.mosque_name, address: info.address, contact_phone: info.contact_phone }}
      texts={{ absent: text("absent"), late: text("late"), contact: text("contact") }}
      staff={(profiles ?? []).flatMap((p) => (p.role !== "admin" && teach.has(p.id) ? [] : [{ id: p.id, name: p.full_name, admin: p.role === "admin", active: p.is_active, username: login.get(p.id) ?? "", me: p.id === me.id }]))}
      myUsername={(me.email ?? "").replace(/@ibn-aljawzy\.local$/, "")}
    />
  );
}
