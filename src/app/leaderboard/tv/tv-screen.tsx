"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { Board } from "@/lib/id/boards";
import { BoardView } from "@/components/id/board";
import { Icon } from "@/components/id/ui";
import { REMINDERS, reminderBoard, secondsOf, type Reminder } from "@/lib/id/reminders";

const of = (k: Reminder["kind"]) => REMINDERS.filter((r) => r.kind === k);
const KINDS = [of("ayah"), of("dhikr"), of("hadith"), of("dhikr")];

/** لوحات النقاط وبينها آيات وأذكار وأحاديث، تبدأ كل يوم من موضع مختلف. تجلب النقاط الجديدة كل دقيقتين، ولا تنطفئ الشاشة */
export function TvScreen({ boards }: { boards: Board[] }) {
  const [k, setK] = useState(0);
  const router = useRouter();
  const [day] = useState(() => Math.floor(Date.now() / 86_400_000));
  // دورة: لوحة نقاط ثم نصّان. وبلا نقاط تتوالى النصوص وحدها
  const { board, seconds } = useMemo(() => {
    const points = boards.length > 0 && k % 3 === 0;
    if (points) return { board: boards[(k / 3) % boards.length], seconds: 20 };
    const n = boards.length ? k - Math.floor(k / 3) - 1 : k;
    const L = KINDS[n % 4];
    // الذكر مرتان في كل دورة، فيتقدّم خطوتين
    const turn = Math.floor(n / 4);
    const r = L[(day + (n % 2 ? turn * 2 + (n % 4 === 3 ? 1 : 0) : turn)) % L.length];
    return { board: reminderBoard(r), seconds: secondsOf(r) };
  }, [k, boards, day]);
  useEffect(() => {
    const t = setTimeout(() => setK((v) => v + 1), seconds * 1000);
    return () => clearTimeout(t);
  }, [k, seconds]);
  useEffect(() => {
    const load = setInterval(() => router.refresh(), 120000);
    let lock: WakeLockSentinel | undefined;
    const keep = () => document.visibilityState === "visible" && navigator.wakeLock?.request("screen").then((l) => (lock = l), () => {});
    keep();
    document.addEventListener("visibilitychange", keep);
    return () => {
      clearInterval(load);
      document.removeEventListener("visibilitychange", keep);
      lock?.release();
    };
  }, [router]);
  return (
    <main className="group fixed inset-0 grid place-items-center" style={{ background: "#0c2a1f" }}>
      <div key={k} className="tv-in" style={{ width: "min(100vw, calc(100dvh * 16 / 9))" }}>
        <BoardView board={board} />
      </div>
      <div className="absolute bottom-3 left-3 flex gap-2 text-white opacity-70 transition-opacity md:opacity-0 md:group-hover:opacity-100 md:focus-within:opacity-100">
        <Link href="/leaderboard" className="ib" style={{ background: "rgb(0 0 0 / .45)" }} aria-label="رجوع">
          <Icon name="إغلاق" size={22} />
        </Link>
        <button type="button" className="ib" style={{ background: "rgb(0 0 0 / .45)" }} aria-label="ملء الشاشة" onClick={() => document.documentElement.requestFullscreen?.().catch(() => {})}>
          <Icon name="تكبير" size={22} />
        </button>
      </div>
    </main>
  );
}
