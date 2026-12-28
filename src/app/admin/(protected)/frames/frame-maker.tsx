"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";
import type { Theme } from "@/lib/frames/kit";
import { Switch } from "@/components/id/controls";
import { Icon, Section } from "@/components/id/ui";

type Kit = typeof import("@/lib/frames/kit");
/** يتذكر الجهاز آخر اختيار للباركود */
const QR_KEY = "altarbaq-qr-frames";
interface Photo {
  im: ImageBitmap;
  x: number;
  y: number;
  z: number;
}

/** يحفظ الصورة في الجهاز. في الجوال تفتح ورقة المشاركة، فتُحفظ في الصور أو تُرسل مباشرة. */
export async function savePhoto(blob: Blob, name: string) {
  const img = new File([blob], name, { type: "image/jpeg" });
  if (matchMedia("(pointer: coarse)").matches && navigator.canShare?.({ files: [img] })) {
    await navigator.share({ files: [img] }).catch(() => {});
    return;
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
  toast.success("حُفظت الصورة");
}

/** يضع الصورة في إطار الحلقات، وكل الرسم على الجهاز. actions أزرار ما بعد الإطار، وتأخذ منه الصورة الجاهزة. support يعرض خيار باركود دعم الحلقات. */
export function FrameMaker({ photo, title: first = "", support = false, actions }: { photo?: Blob; title?: string; support?: boolean; actions: (make: () => Promise<Blob | null>, now: { id: string; title: string }) => ReactNode }) {
  const [kit, setKit] = useState<Kit | null>(null);
  const [frame, setFrame] = useState(0);
  const [theme, setTheme] = useState(0);
  const [title, setTitle] = useState(first.slice(0, 60));
  const [sub, setSub] = useState("");
  const [sel, setSel] = useState(0);
  const [photos, setPhotos] = useState<Record<number, Photo>>({});
  const [qr, setQr] = useState(support);
  const view = useRef<HTMLCanvasElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const fingers = useRef(new Map<number, [number, number]>());
  const pinch = useRef(0);

  useEffect(() => {
    let live = true;
    void import("@/lib/frames/kit").then(async (k) => {
      const family = getComputedStyle(document.querySelector(".id-page") ?? document.body).fontFamily;
      k.setFont(family);
      await Promise.allSettled([document.fonts.load(`700 40px ${family}`, "حلقة"), document.fonts.load(`500 40px ${family}`, "حلقة")]);
      const im = photo && (await createImageBitmap(photo, { imageOrientation: "from-image" }).catch(() => null));
      if (!live) return;
      if (im) {
        setPhotos({ 0: { im, x: 0, y: 0, z: 1 } });
        // للخبر إطاره، وفيه مكان العنوان
        setFrame(Math.max(0, k.FR.findIndex((f) => f.id === "news")));
      }
      try {
        if (support && localStorage.getItem(QR_KEY) === "0") setQr(false);
      } catch {}
      setKit(k);
    });
    return () => {
      live = false;
    };
  }, [photo, support]);

  const F = kit?.FR[frame];
  const T = kit?.TH[theme];
  const wins = kit && F ? kit.winsOf(F) : [];
  const paint = useCallback(
    (x: CanvasRenderingContext2D) => {
      if (!kit) return;
      const f = kit.FR[frame];
      kit.winsOf(f).forEach(([X, Y, W, H], k) => {
        x.save();
        x.beginPath();
        x.rect(X, Y, W, H);
        x.clip();
        const p = photos[k];
        if (p) {
          const s = Math.max(W / p.im.width, H / p.im.height) * p.z;
          const [w, h] = [p.im.width * s, p.im.height * s];
          const mx = (w - W) / 2;
          const my = (h - H) / 2;
          x.drawImage(p.im, X + (W - w) / 2 + kit.cl(p.x, -mx, mx), Y + (H - h) / 2 + kit.cl(p.y, -my, my), w, h);
        } else {
          x.translate(X, Y);
          kit.sample(x, W, H, k % 4);
        }
        x.restore();
      });
      kit.drawFrame(x, f, kit.TH[theme], { a: title.trim(), b: sub.trim() });
      if (qr) kit.badge(x, f, kit.TH[theme]);
    },
    [kit, frame, theme, title, sub, photos, qr]
  );
  useEffect(() => {
    const c = view.current;
    if (!c || !kit) return;
    const id = requestAnimationFrame(() => {
      const f = kit.FR[frame];
      c.width = f.w;
      c.height = f.h;
      const x = c.getContext("2d")!;
      paint(x);
      const w = kit.winsOf(f);
      if (w.length > 1 && w[sel]) {
        const [X, Y, W, H] = w[sel];
        x.lineWidth = 8;
        x.strokeStyle = "#1173AE";
        x.setLineDash([24, 16]);
        x.beginPath();
        x.roundRect(X + 6, Y + 6, W - 12, H - 12, 28);
        x.stroke();
      }
    });
    return () => cancelAnimationFrame(id);
  }, [kit, frame, sel, paint]);

  const load = async (list: FileList | null) => {
    const L = [...(list ?? [])].slice(0, wins.length);
    let k = wins.length > 1 && L.length === 1 ? sel : 0;
    const got: Record<number, Photo> = {};
    for (const f of L) {
      try {
        got[k++] = { im: await createImageBitmap(f, { imageOrientation: "from-image" }), x: 0, y: 0, z: 1 };
      } catch {
        toast.error("هذه الصورة لم تُفتح، جرّب صورة بصيغة JPG أو PNG");
      }
    }
    setPhotos((p) => ({ ...p, ...got }));
   
  };
  const move = (f: (p: Photo) => Photo) =>
    setPhotos((L) => {
      const p = L[sel];
      const w = wins[sel];
      if (!p || !w || !kit) return L;
      const n = f(p);
      const s = Math.max(w[2] / n.im.width, w[3] / n.im.height) * n.z;
      const mx = (n.im.width * s - w[2]) / 2;
      const my = (n.im.height * s - w[3]) / 2;
      return { ...L, [sel]: { ...n, x: kit.cl(n.x, -mx, mx), y: kit.cl(n.y, -my, my) } };
    });
  const at = (e: React.PointerEvent<HTMLCanvasElement>): [number, number] => {
    const r = e.currentTarget.getBoundingClientRect();
    const s = e.currentTarget.width / r.width;
    return [(e.clientX - r.left) * s, (e.clientY - r.top) * s];
  };
  const make = async () => {
    if (!F || !kit) return null;
    if (!Object.keys(photos).length) {
      toast.error("اختر صورة أولًا");
      return null;
    }
    const c = document.createElement("canvas");
    c.width = F.w;
    c.height = F.h;
    paint(c.getContext("2d")!);
    const blob = await new Promise<Blob | null>((r) => c.toBlob(r, "image/jpeg", 0.94));
    if (!blob) toast.error("لم تجهز الصورة، جرّب مرة أخرى");
    return blob;
  };

  const cur = photos[sel];
  return (
        <div className="two">
          <div className="grid content-start gap-3">
            <div className="grid min-h-[260px] place-items-center rounded-[22px] p-3" style={{ background: "var(--sage)" }}>
              {kit ? (
                <canvas
                  ref={view}
                  tabIndex={0}
                  role="img"
                  aria-label="الصورة داخل الإطار. حرّكها بإصبعك أو بالأسهم"
                  className="max-h-[52vh] max-w-full touch-none rounded-[6px] md:max-h-[70vh]"
                  style={{ aspectRatio: F ? `${F.w}/${F.h}` : undefined }}
                  onPointerDown={(e) => {
                    e.currentTarget.setPointerCapture(e.pointerId);
                    const [a, b] = at(e);
                    fingers.current.set(e.pointerId, [a, b]);
                    const k = wins.findIndex((w) => a >= w[0] && a <= w[0] + w[2] && b >= w[1] && b <= w[1] + w[3]);
                    if (k >= 0 && k !== sel) setSel(k);
                    else if (k >= 0 && !photos[k] && fingers.current.size === 1) file.current?.click();
                  }}
                  onPointerMove={(e) => {
                    const o = fingers.current.get(e.pointerId);
                    if (!o) return;
                    const n = at(e);
                    fingers.current.set(e.pointerId, n);
                    if (fingers.current.size === 2) {
                      const [u, v] = [...fingers.current.values()];
                      const d = Math.hypot(u[0] - v[0], u[1] - v[1]);
                      const q = pinch.current ? d / pinch.current : 1;
                      pinch.current = d;
                      move((p) => ({ ...p, z: Math.min(4, Math.max(1, p.z * q)) }));
                    } else move((p) => ({ ...p, x: p.x + n[0] - o[0], y: p.y + n[1] - o[1] }));
                  }}
                  onPointerUp={(e) => {
                    fingers.current.delete(e.pointerId);
                    pinch.current = 0;
                  }}
                  onPointerCancel={(e) => {
                    fingers.current.delete(e.pointerId);
                    pinch.current = 0;
                  }}
                  onKeyDown={(e) => {
                    const d = ({ ArrowLeft: [-20, 0], ArrowRight: [20, 0], ArrowUp: [0, -20], ArrowDown: [0, 20] } as Record<string, number[]>)[e.key];
                    if (!d || !cur) return;
                    e.preventDefault();
                    move((p) => ({ ...p, x: p.x + d[0], y: p.y + d[1] }));
                  }}
                />
              ) : (
                <span>لحظة</span>
              )}
            </div>
            <label className="flex items-center gap-3">
              <span className="font-medium">التكبير</span>
              <input type="range" min={1} max={4} step={0.01} className="h-11 flex-1" style={{ accentColor: "var(--deep)" }} disabled={!cur} value={cur?.z ?? 1} onChange={(e) => { const z = Number(e.target.value); move((p) => ({ ...p, x: (p.x * z) / p.z, y: (p.y * z) / p.z, z })); }} />
            </label>
            <input ref={file} type="file" accept="image/*" multiple={wins.length > 1} hidden onChange={(e) => { void load(e.target.files).then(() => { if (file.current) file.current.value = ""; }); }} />
            <div className="grid grid-cols-2 gap-2.5">
              <button type="button" className="btn s" onClick={() => file.current?.click()} disabled={!kit}>
                <Icon name="صورة" size={20} />
                {wins.length > 1 ? "اختر الصور" : "اختر صورة"}
              </button>
              {actions(make, { id: F?.id ?? "", title: title.trim() })}
            </div>
            {wins.length > 1 && <p className="text-center text-[14px]">اختر حتى أربع صور. اضغط على أي خانة لتحريك صورتها.</p>}
          </div>
          <div className="grid content-start gap-[26px]">
            <Section title="الإطار">
              <div className="grid grid-cols-4 gap-2.5">
                {kit?.FR.map((f, k) => (
                  <button key={f.id} type="button" aria-pressed={k === frame} onClick={() => { setFrame(k); setSel(0); }} className="grid content-between justify-items-center gap-1 rounded-2xl bg-white p-2 text-[13px] font-medium aria-pressed:shadow-[inset_0_0_0_3px_var(--deep)] aria-pressed:font-bold">
                    <Thumb kit={kit} k={k} theme={theme} />
                    {f.n}
                  </button>
                ))}
              </div>
            </Section>
            <Section title={T ? `اللون، ${T.i < 0 ? T.n : `حلقة الشيخ ${T.n}`}` : "اللون"}>
              <div className="flex flex-wrap gap-2.5">
                {kit?.TH.map((t: Theme, k) => (
                  <button key={t.n} type="button" aria-label={t.n} aria-pressed={k === theme} onClick={() => setTheme(k)} className="size-11 rounded-full shadow-[inset_0_0_0_1px_#12392b33] aria-pressed:outline-3 aria-pressed:outline-offset-3 aria-pressed:outline-[var(--deep)]" style={{ background: t.b }} />
                ))}
              </div>
            </Section>
            <Section title="الكتابة">
              <div className="grid gap-3">
                <label className="font-medium">
                  العنوان
                  <input className="inp font-normal" maxLength={60} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="مثل: ختم أول جزء" />
                </label>
                <label className="font-medium">
                  سطر صغير تحته
                  <input className="inp font-normal" maxLength={60} value={sub} onChange={(e) => setSub(e.target.value)} placeholder="مثل: حلقة الشيخ ابن باز" />
                </label>
              </div>
            </Section>
            {support && (
              <div className="flex min-h-11 items-center justify-between gap-3">
                <span className="font-medium">باركود دعم الحلقات</span>
                <Switch
                  on={qr}
                  label="باركود دعم الحلقات"
                  onChange={(v) => {
                    setQr(v);
                    try {
                      localStorage.setItem(QR_KEY, v ? "1" : "0");
                    } catch {}
                  }}
                />
              </div>
            )}
          </div>
        </div>
  );
}

function Thumb({ kit, k, theme }: { kit: Kit; k: number; theme: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const f = kit.FR[k];
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const big = document.createElement("canvas");
    big.width = f.w;
    big.height = f.h;
    kit.composed(big.getContext("2d")!, f, kit.TH[theme], {}, k % 4);
    const x = c.getContext("2d")!;
    x.imageSmoothingQuality = "high";
    x.clearRect(0, 0, c.width, c.height);
    x.drawImage(big, 0, 0, c.width, c.height);
  }, [kit, k, theme, f]);
  return <canvas ref={ref} height={156} width={Math.round((156 * f.w) / f.h)} className="h-auto max-h-[78px] w-auto max-w-full rounded" aria-hidden="true" />;
}
