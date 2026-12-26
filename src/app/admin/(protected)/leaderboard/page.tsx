import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { getLeaders } from "@/lib/leaders";
import { circleRef, circleStyle } from "@/lib/id/circles";
import { paperBoard, raceBoard, tvBoard } from "@/lib/id/boards";
import { firstName, fmt, publicName } from "@/lib/id/words";
import { REMINDERS, reminderBoard } from "@/lib/id/reminders";
import { hijriFull, todayRiyadh } from "@/lib/date";
import { Head, Icon, Row, Section, ShamsaSmall } from "@/components/id/ui";
import { BoardActions, BoardView } from "@/components/id/board";
import { HeadTools } from "@/components/layout/head-tools";

export default async function LeaderboardPage() {
  const { all, circles, season } = await getLeaders(await createClient(), { full: true });
  const top = all.slice(0, 10);
  const started = (top[0]?.points ?? 0) > 0;
  const pub = top.map((r) => ({ name: publicName(r.name), circle: circleRef(r.circle), points: r.points }));
  const two = (n: string) => n.split(" ").slice(0, firstName(n).includes(" ") ? 3 : 2).join(" ");
  const tv = tvBoard(pub, season ? `مجموع النقاط في ${season}` : "مجموع النقاط منذ بداية الموسم");
  const race = raceBoard(circles.map((c) => ({ circle: circleRef(c.name), avg: c.avg })));
  const paper = paperBoard(top.map((r, k) => ({ ...pub[k], name: two(r.name) })), hijriFull(todayRiyadh()));
  const screen = (
    <div>
      <BoardView board={started ? tv : reminderBoard(REMINDERS[0])} className="rounded-[14px]" />
      <b className="mt-2.5 block">شاشة المسجد</b>
      <small className="block">{started ? "النقاط وسباق الحلقات، وبينها آيات وأذكار وأحاديث" : "آيات وأذكار وأحاديث الآن، وتدخل معها النقاط مع أول نقطة"}</small>
      <Link href="/leaderboard/tv" target="_blank" className="btn w mt-2.5">
        <Icon name="تكبير" size={20} />
        اعرضها ملء الشاشة
      </Link>
    </div>
  );
  return (
    <>
      <Head title="لوحة الصدارة" sub="تتحدث وحدها مع كل نقطة" actions={<HeadTools />} />
      <main className="pad">
        {!started ? (
          <div className="grid gap-[26px] md:grid-cols-2">
            {screen}
            <p className="wcard self-start text-center">
              تظهر لوحات النقاط مع أول نقطة هذا الموسم.{" "}
              <Link href="/admin/points" className="lnk">
                امنح نقاطًا
              </Link>
            </p>
          </div>
        ) : (
          <>
            <div className="grid gap-[26px] md:grid-cols-2">
              {screen}
              {circles.length > 1 && (
                <div>
                  <BoardView board={race} className="rounded-[14px]" />
                  <b className="mt-2.5 block">سباق الحلقات</b>
                  <small className="block">بمتوسط الطالب، فتتساوى الصغيرة والكبيرة</small>
                  <BoardActions boards={[race]} name="سباق الحلقات" className="mt-2.5" />
                </div>
              )}
            </div>
            <div className="two mt-7">
              <div className="max-w-[440px]">
                <div className="shw">
                  <BoardView board={paper} className="off" />
                </div>
                <b className="mt-2.5 block">ورقة A3 للتعليق</b>
                <small className="block">اطبعها كل أسبوع</small>
                <BoardActions boards={[paper]} name="أبطال الحلقات" className="mt-2.5" />
              </div>
              <Section title="أعلى عشرة الآن">
                <div className="list">
                  {top.map((s, k) => (
                    <Row
                      key={s.id}
                      href={`/admin/students/${s.id}`}
                      start={
                        <>
                          <b className="w-6">{k + 1}</b>
                          <ShamsaSmall i={circleStyle(s.circle).i} w={34} />
                        </>
                      }
                      title={s.name}
                      sub={circleStyle(s.circle).short}
                      end={<b className="text-[18px]">{fmt(s.points)}</b>}
                    />
                  ))}
                </div>
              </Section>
            </div>
          </>
        )}
      </main>
    </>
  );
}
