import { createClient } from "@/lib/supabase/server";
import { getLeaders } from "@/lib/leaders";
import { circleRef } from "@/lib/id/circles";
import { raceBoard, tvBoard } from "@/lib/id/boards";
import { TvScreen } from "./tv-screen";

export const metadata = { title: "شاشة المسجد" };

export default async function TvPage() {
  const { all, circles, season } = await getLeaders(await createClient());
  const top = all.filter((r) => r.points > 0).slice(0, 10).map((r) => ({ name: r.name, circle: circleRef(r.circle), points: r.points }));
  // قبل أول نقطة في الموسم تكفي الآيات والأذكار والأحاديث
  const boards = top.length ? [tvBoard(top, season ? `مجموع النقاط في ${season}` : "مجموع النقاط منذ بداية الموسم")] : [];
  if (top.length && circles.length > 1) boards.push(raceBoard(circles.map((c) => ({ circle: circleRef(c.name), avg: c.avg }))));
  return <TvScreen boards={boards} />;
}
