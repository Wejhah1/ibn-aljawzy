"use server";

import { revalidatePath } from "next/cache";
import { staffDb, TRY, type Result } from "@/lib/accounts";
import { notifyNewsPublished } from "@/app/admin/notifications-actions";

export async function saveHomeAction(o: { hero_title: string; hero_subtitle: string }): Promise<Result> {
  const { db, error: no } = await staffDb();
  if (no) return { error: no };
  const { data } = await db.auth.getUser();
  const rows = (["hero_title", "hero_subtitle"] as const).map((key) => ({ category: "homepage", key, value: String(o[key] ?? "").trim().slice(0, 300), updated_by: data.user?.id }));
  const { error } = await db.from("app_settings").upsert(rows, { onConflict: "category,key" });
  if (error) return { error: TRY };
  revalidatePath("/admin/content");
  revalidatePath("/");
  return {};
}

export interface NewsInput {
  id?: string;
  title: string;
  body: string;
  image_url: string;
  category: string;
  is_published: boolean;
}
export async function saveNewsAction(o: NewsInput): Promise<Result> {
  const title = String(o.title ?? "").trim();
  const body = String(o.body ?? "").trim();
  const image = String(o.image_url ?? "").trim();
  if (!title) return { error: "اكتب عنوان الخبر" };
  if (image && !/^https:\/\/\S+$/.test(image)) return { error: "رابط الصورة يبدأ بـ https" };
  const { db, error: no } = await staffDb();
  if (no) return { error: no };
  const row = { title, body: body || null, image_url: image || null, category: String(o.category ?? "").trim() || "إعلان", is_published: !!o.is_published };
  if (o.id) {
    const { data: before } = await db.from("news_posts").select("is_published").eq("id", o.id).maybeSingle();
    if (!before) return { error: "هذا الخبر حُذف" };
    const { error } = await db.from("news_posts").update(row).eq("id", o.id);
    if (error) return { error: TRY };
    if (row.is_published && !before.is_published) notifyNewsPublished(title, body, o.id).catch((e) => console.error("فشل إشعار الخبر:", e));
  } else {
    const { data } = await db.auth.getUser();
    const { error } = await db.from("news_posts").insert({ ...row, created_by: data.user?.id });
    if (error) return { error: TRY };
  }
  revalidatePath("/admin/content");
  revalidatePath("/");
  return {};
}

export async function deleteNewsAction(id: string): Promise<Result> {
  const { db, error: no } = await staffDb();
  if (no) return { error: no };
  const { error } = await db.from("news_posts").delete().eq("id", id);
  if (error) return { error: "لم يُحذف، جرّب مرة أخرى" };
  revalidatePath("/admin/content");
  revalidatePath("/");
  return {};
}
