import Link from "next/link";
import { HeadTools } from "@/components/layout/head-tools";
import { Head } from "./ui";

/** مكان شاشة الحضور أو النقاط حين لا يوجد موسم مفتوح */
export function SeasonOver({ title, season, what }: { title: string; season: { id: string; name: string } | null; what: string }) {
  return (
    <>
      <Head title={title} actions={<HeadTools />} />
      <main className="pad">
        <section className="wcard mx-auto grid max-w-[560px] gap-3 text-center" style={{ padding: 24 }}>
          <h2 className="text-[22px] font-bold">{season ? "انتهى الموسم" : "لا يوجد موسم حالي"}</h2>
          <p>{season ? `${what}. إن بقي شيء فتراجع عن الإنهاء من صفحة الموسم.` : "ابدأ موسمًا جديدًا ليُفتح التحضير والنقاط."}</p>
          <Link href={season ? "/admin/seasons?new=1" : "/admin/seasons"} className="btn w">
            ابدأ موسمًا جديدًا
          </Link>
          {season && (
            <Link href={`/admin/seasons/${season.id}`} className="btn s w">
              نتائج {season.name}
            </Link>
          )}
        </section>
      </main>
    </>
  );
}
