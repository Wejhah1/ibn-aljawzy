"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { staffDb, TRY, type Result } from "@/lib/accounts";
import { deleteDoc, putDoc } from "@/lib/docs";
import { photoSize } from "@/lib/photo";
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

/** يحذف صورة لم يعد لها خبر. بقاؤها لا يضر، ففشل حذفها لا يُفشل الحفظ. */
async function dropPhoto(db: Awaited<ReturnType<typeof staffDb>>["db"], url: string | null | undefined) {
  const old = url && photoSize(url);
  if (old) await deleteDoc(db, "photo", old.id).catch((e) => console.error("حذف صورة الخبر:", e));
}
const refresh = () => {
  revalidatePath("/admin/content");
  revalidatePath("/");
};

/** photo صورة جديدة صغّرها المتصفح، و keep تعني إبقاء الصورة الحالية */
export async function saveNewsAction(f: FormData): Promise<Result> {
  const text = (k: string, max: number) => String(f.get(k) ?? "").trim().slice(0, max);
  const id = text("id", 36);
  const title = text("title", 150);
  const body = text("body", 3000);
  if (!title) return { error: "اكتب عنوان الخبر" };
  const photo = f.get("photo");
  const size = text("size", 20);
  let bytes: Buffer | null = null;
  if (photo instanceof Blob) {
    if (photo.size > 2_000_000 || !/^\d{1,5}x\d{1,5}$/.test(size)) return { error: "الصورة كبيرة، جرّب غيرها" };
    bytes = Buffer.from(await photo.arrayBuffer());
    if (bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes[2] !== 0xff) return { error: "هذه الصورة لم تُقبل، جرّب غيرها" };
  }
  const { db, error: no } = await staffDb();
  if (no) return { error: no };
  const { data: before } = id ? await db.from("news_posts").select("is_published, image_url").eq("id", id).maybeSingle() : { data: null };
  if (id && !before) return { error: "هذا الخبر حُذف" };

  let image = f.get("keep") ? (before?.image_url ?? null) : null;
  if (bytes) {
    const key = randomUUID();
    try {
      await putDoc(db, "photo", key, { d: bytes.toString("base64") });
    } catch {
      return { error: "لم تُرفع الصورة، جرّب مرة أخرى" };
    }
    image = `/api/photo/${key}-${size}`;
  }
  const row = { title, body: body || null, image_url: image, category: text("category", 40) || "إعلان", is_published: !!f.get("is_published") };
  const { data: me } = await db.auth.getUser();
  const { error } = id ? await db.from("news_posts").update(row).eq("id", id) : await db.from("news_posts").insert({ ...row, created_by: me.user?.id });
  if (error) {
    if (bytes) await dropPhoto(db, image);
    return { error: TRY };
  }
  if (before && before.image_url !== image) await dropPhoto(db, before.image_url);
  if (before && !before.is_published && row.is_published) notifyNewsPublished(title, body, id).catch((e) => console.error("فشل إشعار الخبر:", e));
  refresh();
  return {};
}

export async function deleteNewsAction(id: string): Promise<Result> {
  const { db, error: no } = await staffDb();
  if (no) return { error: no };
  const { data: old } = await db.from("news_posts").select("image_url").eq("id", id).maybeSingle();
  const { error } = await db.from("news_posts").delete().eq("id", id);
  if (error) return { error: "لم يُحذف، جرّب مرة أخرى" };
  await dropPhoto(db, old?.image_url);
  refresh();
  return {};
}
