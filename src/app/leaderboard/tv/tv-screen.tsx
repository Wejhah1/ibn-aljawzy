"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { Board } from "@/lib/id/boards";
import { BoardView } from "@/components/id/board";
import { Icon } from "@/components/id/ui";

/** تتبدّل بين الطلاب والحلقات كل 20 ثانية، وتجلب النقاط الجديدة كل دقيقتين، ولا تنطفئ الشاشة */
export function TvScreen({ boards }: { boards: Board[] }) {
  const [k, setK] = useState(0);
  const router = useRouter();
  useEffect(() => {
    const flip = setInterval(() => setK((v) => v + 1), 20000);
    const load = setInterval(() => router.refresh(), 120000);
    let lock: WakeLockSentinel | undefined;
    const keep = () => document.visibilityState === "visible" && navigator.wakeLock?.request("screen").then((l) => (lock = l), () => {});
    keep();
    document.addEventListener("visibilitychange", keep);
    return () => {
      clearInterval(flip);
      clearInterval(load);
      document.removeEventListener("visibilitychange", keep);
      lock?.release();
    };
  }, [router]);
  return (
    <main className="group fixed inset-0 grid place-items-center" style={{ background: "#0c2a1f" }}>
      <div style={{ width: "min(100vw, calc(100dvh * 16 / 9))" }}>
        <BoardView board={boards[k % boards.length]} />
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
