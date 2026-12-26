"use client";

import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { FrameMaker } from "@/app/admin/(protected)/frames/frame-maker";
import { deleteNewsAction, saveNewsAction } from "@/app/admin/(protected)/content/actions";
import { NET, Problem, useRun } from "@/components/accounts";
import { Chips, Sheet, Switch } from "@/components/id/controls";
import { Icon, Row } from "@/components/id/ui";
import { shrink } from "@/lib/shrink";

export interface News {
  id: string;
  title: string;
  body: string | null;
  image_url: string | null;
  category: string;
  is_published: boolean;
  published_at: string;
}
const KINDS = ["إعلان", "إنجاز", "فعالية", "تكريم"];

/** عنوان مؤقت لصورة في الجهاز */
function useUrl(blob: Blob | null) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    if (!blob) return;
    const u = URL.createObjectURL(blob);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- العنوان يُنشأ في المتصفح ويُحذف مع الصورة
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [blob]);
  return blob ? url : "";
}

/** نافذة الخبر: من صفحة الأخبار، أو من صفحة الإطارات ومعها الصورة جاهزة */
export function NewsSheet({ news: n, photo, title = "", onClose }: { news?: News; photo?: Blob; title?: string; onClose: (saved?: string) => void }) {
  const [v, set] = useState({ title: n?.title ?? title, body: n?.body ?? "", category: n?.category ?? KINDS[0], is_published: n?.is_published ?? true });
  /** كما اختيرت من الجهاز، ليُوضع عليها الإطار */
  const [raw, setRaw] = useState<Blob | null>(null);
  /** ما سيُرفع */
  const [fresh, setFresh] = useState<Blob | null>(photo ?? null);
  const [kept, setKept] = useState(n?.image_url ?? "");
  const [framing, setFraming] = useState(false);
  const [sure, setSure] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const { error, busy, run } = useRun();
  const url = useUrl(fresh);
  const shown = fresh ? url : kept;
  const kinds = KINDS.includes(v.category) ? KINDS : [v.category, ...KINDS];

  const pick = async (f?: File) => {
    if (!f) return;
    try {
      (await createImageBitmap(f)).close();
      setRaw(f);
      setFresh(f);
    } catch {
      toast.error("هذه الصورة لم تُفتح، جرّب صورة بصيغة JPG أو PNG");
    }
  };
  const send = async () => {
    const f = new FormData();
    if (n) f.set("id", n.id);
    for (const k of ["title", "body", "category"] as const) f.set(k, v[k]);
    if (v.is_published) f.set("is_published", "1");
    if (!fresh && kept) f.set("keep", "1");
    if (fresh) {
      const s = await shrink(fresh);
      f.set("photo", s.blob, "photo.jpg");
      f.set("size", `${s.width}x${s.height}`);
    }
    return saveNewsAction(f).catch(() => ({ error: NET }));
  };

  return (
    <Sheet label="الخبر" onClose={() => onClose()} maxWidth={framing ? "1000px" : undefined}>
      {raw && (
        <div className={framing ? "" : "hidden"}>
          <div className="mb-4 flex items-center gap-3">
            <button type="button" className="ib" style={{ background: "var(--l)" }} aria-label="رجوع إلى الخبر" onClick={() => setFraming(false)}>
              <Icon name="رجوع" size={20} />
            </button>
            <h2>إطار الصورة</h2>
          </div>
          <FrameMaker
            key={`${(raw as File).name}${raw.size}`}
            photo={raw}
            title={v.title}
            actions={(make) => (
              <button
                type="button"
                className="btn"
                onClick={async () => {
                  const b = await make();
                  if (!b) return;
                  setFresh(b);
                  setFraming(false);
                }}
              >
                ضعها في الخبر
              </button>
            )}
          />
        </div>
      )}
      <form
        className={framing ? "hidden" : "grid gap-4"}
        onSubmit={(e) => {
          e.preventDefault();
          run(send, () => onClose(n ? "حُفظ" : v.is_published ? "نُشر الخبر" : "حُفظ مخفيًا"));
        }}
      >
        <h2>{n ? "تعديل الخبر" : "خبر جديد"}</h2>
        <input ref={file} type="file" accept="image/*" hidden aria-label="صورة الخبر" onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = ""; }} />
        {shown ? (
          <div className="grid gap-2.5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={shown} alt="صورة الخبر" className="mx-auto max-h-[300px] max-w-full rounded-[18px]" />
            {raw && (
              <button type="button" className="btn g" onClick={() => setFraming(true)}>
                <Icon name="صورة" size={20} />
                {fresh === raw ? "ضعها في إطار" : "عدّل الإطار"}
              </button>
            )}
            <div className="grid grid-cols-2 gap-2.5">
              <button type="button" className="btn s t" onClick={() => file.current?.click()}>
                صورة أخرى
              </button>
              <button type="button" className="btn s t" onClick={() => { setRaw(null); setFresh(null); setKept(""); }}>
                بلا صورة
              </button>
            </div>
          </div>
        ) : (
          <button type="button" className="grid min-h-[130px] place-items-center content-center gap-1.5 rounded-[18px] bg-white font-bold" style={{ border: "2px dashed #b9ccbc", color: "var(--c)" }} onClick={() => file.current?.click()}>
            <Icon name="صورة" size={34} />
            أضف صورة
            <small style={{ color: "var(--soft)", fontWeight: 500 }}>وتقدر تضعها في إطار الحلقات</small>
          </button>
        )}
        <label className="fld">
          العنوان
          <input required maxLength={150} value={v.title} onChange={(e) => set({ ...v, title: e.target.value })} />
        </label>
        <Chips label="نوع الخبر" value={v.category} onChange={(category) => set({ ...v, category })} items={kinds.map((k) => [k, k] as const)} />
        <label className="fld">
          النص، إن أردت
          <textarea rows={4} maxLength={3000} value={v.body} onChange={(e) => set({ ...v, body: e.target.value })} />
        </label>
        <div className="list">
          <Row title="يراه الزوار" sub={v.is_published ? "في الصفحة الرئيسية" : "مخفي الآن"} end={<Switch on={v.is_published} label="يراه الزوار" onChange={(is_published) => set({ ...v, is_published })} />} />
        </div>
        <Problem text={error} />
        <button type="submit" className="btn w" disabled={busy}>
          {busy ? "لحظة" : n ? "احفظ" : v.is_published ? "انشره" : "احفظه"}
        </button>
        {n && (
          <button type="button" className="btn r w" disabled={busy} onClick={() => (sure ? run(() => deleteNewsAction(n.id), () => onClose("حُذف الخبر")) : setSure(true))}>
            <Icon name="حذف" size={20} />
            {sure ? "اضغط مرة أخرى لحذفه نهائيًا" : "احذف الخبر"}
          </button>
        )}
      </form>
    </Sheet>
  );
}
