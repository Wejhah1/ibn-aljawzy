import { redirect } from "next/navigation";

/** الرابط القديم لبطاقات الطلاب */
export default async function OldCards({ searchParams }: PageProps<"/admin/printing/cards">) {
  const { circle } = await searchParams;
  redirect(`/admin/printing?tab=cards${typeof circle === "string" && circle ? `&circle=${circle}` : ""}`);
}
