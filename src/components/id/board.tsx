"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { toast } from "sonner";
import type { Board } from "@/lib/id/boards";
import { Icon } from "./ui";

/** يعرض لوحة بمقاسها الحقيقي مصغّرةً إلى عرض الحاوية. النصوص هُرّبت عند بناء اللوحة. */
export function BoardView({ board, className }: { board: Board; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const fit = () => setScale(el.clientWidth / board.w);
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, [board.w]);
  return (
    <div ref={ref} className={`relative w-full overflow-hidden ${className ?? ""}`} style={{ aspectRatio: `${board.w}/${board.h}` }}>
      <div
        style={{ position: "absolute", top: 0, right: 0, width: board.w, height: board.h, transformOrigin: "100% 0", transform: `scale(${scale})`, visibility: scale ? "visible" : "hidden" }}
        dangerouslySetInnerHTML={{ __html: board.html }}
      />
    </div>
  );
}

/** يطبع اللوحات صفحةً صفحة بمقاسها، دون قوائم الموقع */
export async function printBoards(boards: Board[]) {
  if (!boards.length) return;
  const { w, h } = boards[0];
  const frame = document.createElement("iframe");
  frame.setAttribute("aria-hidden", "true");
  frame.style.cssText = "position:fixed;left:-10000px;top:0;width:1200px;height:900px;border:0";
  document.body.append(frame);
  const doc = frame.contentDocument!;
  const css = [...document.querySelectorAll('link[rel="stylesheet"],style')].map((e) => e.outerHTML).join("");
  doc.open();
  doc.write(
    `<!doctype html><html lang="ar" dir="rtl" class="${document.documentElement.className}"><head><base href="${location.origin}">${css}<style>@page{size:${w}px ${h}px;margin:0}html,body{margin:0!important;padding:0!important;height:auto!important;min-height:0!important;background:#fff!important;display:block!important}*{-webkit-print-color-adjust:exact!important;print-color-adjust:exact!important}.sheet-p{width:${w}px;height:${h}px;overflow:hidden;break-after:page}.sheet-p:last-child{break-after:auto}</style></head><body>${boards.map((b) => `<div class="sheet-p">${b.html}</div>`).join("")}</body></html>`
  );
  doc.close();
  const win = frame.contentWindow!;
  await new Promise<void>((r) => (doc.readyState === "complete" ? r() : win.addEventListener("load", () => r(), { once: true })));
  await doc.fonts?.ready;
  await Promise.all([...doc.images].map((i) => (i.complete ? null : new Promise((r) => (i.onload = i.onerror = r)))));
  win.addEventListener("afterprint", () => setTimeout(() => frame.remove(), 500));
  win.focus();
  win.print();
}

async function toPng(board: Board, ratio: number) {
  const { toBlob } = await import("html-to-image");
  const box = document.createElement("div");
  box.style.cssText = "position:fixed;left:-10000px;top:0";
  box.innerHTML = board.html;
  document.body.append(box);
  try {
    await document.fonts.ready;
    await Promise.all([...box.querySelectorAll("img")].map((i) => i.decode().catch(() => {})));
    const blob = await toBlob(box.firstElementChild as HTMLElement, { width: board.w, height: board.h, pixelRatio: ratio });
    if (!blob) throw new Error("empty");
    return blob;
  } finally {
    box.remove();
  }
}

/** يشارك الصورة في الجوال، ويحفظها في الكمبيوتر */
export async function shareBoard(board: Board, name: string) {
  const blob = await toPng(board, board.w > 1300 ? 1 : 2);
  const file = new File([blob], `${name}.png`, { type: "image/png" });
  if (matchMedia("(pointer: coarse)").matches && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return;
    } catch (e) {
      if ((e as Error).name === "AbortError") return;
    }
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = file.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}

export function BoardActions({ boards, name, className }: { boards: Board[]; name: string; className?: string }) {
  const [busy, setBusy] = useState<"print" | "image" | null>(null);
  const run = (k: "print" | "image", f: () => Promise<void>) => async () => {
    setBusy(k);
    try {
      await f();
    } catch {
      toast.error("تعذّر تجهيز الورقة، جرّب مرة أخرى");
    } finally {
      setBusy(null);
    }
  };
  return (
    <div className={`flex gap-2.5 ${className ?? ""}`}>
      <button type="button" className="btn flex-1" disabled={!!busy || !boards.length} onClick={run("print", () => printBoards(boards))}>
        <Icon name="طباعة" size={22} />
        {busy === "print" ? "لحظة" : "اطبع"}
      </button>
      {boards.length === 1 && (
        <button type="button" className="btn s flex-1" disabled={!!busy} onClick={run("image", () => shareBoard(boards[0], name))}>
          <Icon name="تنزيل" size={22} />
          {busy === "image" ? "لحظة" : "احفظها صورة"}
        </button>
      )}
    </div>
  );
}
