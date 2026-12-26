"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Problem, useRun } from "@/components/accounts";
import { Chips, Sheet, Switch } from "@/components/id/controls";
import { Go, Icon, Row, Section, Sq } from "@/components/id/ui";
import { hijriDate } from "@/lib/date";
import { deleteNewsAction, saveHomeAction, saveNewsAction } from "./actions";

interface News {
  id: string;
  title: string;
  body: string | null;
  image_url: string | null;
  category: string;
  is_published: boolean;
  published_at: string;
}
type Home = { hero_title: string; hero_subtitle: string };
const KINDS = ["إعلان", "إنجاز", "فعالية", "تكريم"];

export function ContentClient({ homepage, news }: { homepage: Home; news: News[] }) {
  const [open, setOpen] = useState<null | "home" | "new" | News>(null);
  const done = (t: string) => {
    toast.success(t);
    setOpen(null);
  };
  return (
    <main className="pad" style={{ maxWidth: 760 }}>
      <button type="button" className="btn w" onClick={() => setOpen("new")}>
        <Icon name="زائد" size={22} />
        خبر جديد
      </button>
      <Section title="الأخبار" className="mt-6">
        {news.length ? (
          <div className="list">
            {news.map((n) => (
              <Row
                key={n.id}
                onClick={() => setOpen(n)}
                start={
                  n.image_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={n.image_url} alt="" className="h-[52px] w-[52px] flex-none rounded-[14px] object-cover" />
                  ) : (
                    <Sq icon="خبر" />
                  )
                }
                title={n.title}
                sub={`${n.is_published ? n.category : "مخفي"}، ${hijriDate(n.published_at)}`}
                end={<Go />}
              />
            ))}
          </div>
        ) : (
          <p className="wcard text-center">لا أخبار بعد</p>
        )}
      </Section>
      <Section title="الصفحة الرئيسية" className="mt-6">
        <div className="list">
          <Row onClick={() => setOpen("home")} start={<Sq icon="بيت" />} title="العبارة أعلى الصفحة" sub={homepage.hero_title || "رحلة الأنس مع القرآن الكريم"} end={<Go />} />
        </div>
      </Section>
      {open && (
        <Sheet label="الأخبار" onClose={() => setOpen(null)}>
          {open === "home" ? <HomeForm home={homepage} onDone={() => done("حُفظ")} /> : <NewsForm news={open === "new" ? undefined : open} onDone={done} />}
        </Sheet>
      )}
    </main>
  );
}

function HomeForm({ home, onDone }: { home: Home; onDone: () => void }) {
  const [v, set] = useState(home);
  const { error, busy, run } = useRun();
  return (
    <form
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => saveHomeAction(v), onDone);
      }}
    >
      <h2>العبارة أعلى الصفحة</h2>
      <label className="fld">
        العنوان
        <input maxLength={120} value={v.hero_title} onChange={(e) => set({ ...v, hero_title: e.target.value })} placeholder="رحلة الأنس مع القرآن الكريم" />
      </label>
      <label className="fld">
        الوصف تحته
        <textarea rows={3} maxLength={300} value={v.hero_subtitle} onChange={(e) => set({ ...v, hero_subtitle: e.target.value })} placeholder="حلقات للطلاب بعد صلاة العصر، من الأحد إلى الخميس، في مسجد الطرباق." />
      </label>
      <Problem text={error} />
      <button type="submit" className="btn w" disabled={busy}>
        {busy ? "لحظة" : "احفظ"}
      </button>
    </form>
  );
}

function NewsForm({ news: n, onDone }: { news?: News; onDone: (t: string) => void }) {
  const [v, set] = useState({ title: n?.title ?? "", body: n?.body ?? "", image_url: n?.image_url ?? "", category: n?.category ?? KINDS[0], is_published: n?.is_published ?? true });
  const [sure, setSure] = useState(false);
  const { error, busy, run } = useRun();
  const kinds = KINDS.includes(v.category) ? KINDS : [v.category, ...KINDS];
  return (
    <form
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => saveNewsAction({ id: n?.id, ...v }), () => onDone(n ? "حُفظ" : v.is_published ? "نُشر الخبر" : "حُفظ مخفيًا"));
      }}
    >
      <h2>{n ? "تعديل الخبر" : "خبر جديد"}</h2>
      <label className="fld">
        العنوان
        <input required maxLength={150} value={v.title} onChange={(e) => set({ ...v, title: e.target.value })} />
      </label>
      <Chips label="نوع الخبر" value={v.category} onChange={(category) => set({ ...v, category })} items={kinds.map((k) => [k, k] as const)} />
      <label className="fld">
        النص
        <textarea rows={4} maxLength={3000} value={v.body} onChange={(e) => set({ ...v, body: e.target.value })} />
      </label>
      <label className="fld">
        رابط صورة، إن وُجدت
        <input dir="ltr" value={v.image_url} onChange={(e) => set({ ...v, image_url: e.target.value })} placeholder="https://" />
      </label>
      <div className="list">
        <Row title="يراه الزوار" sub={v.is_published ? "في الصفحة الرئيسية" : "مخفي الآن"} end={<Switch on={v.is_published} label="يراه الزوار" onChange={(is_published) => set({ ...v, is_published })} />} />
      </div>
      <Problem text={error} />
      <button type="submit" className="btn w" disabled={busy}>
        {busy ? "لحظة" : n ? "احفظ" : v.is_published ? "انشره" : "احفظه"}
      </button>
      {n && (
        <button type="button" className="btn r w" disabled={busy} onClick={() => (sure ? run(() => deleteNewsAction(n.id), () => onDone("حُذف الخبر")) : setSure(true))}>
          <Icon name="حذف" size={20} />
          {sure ? "اضغط مرة أخرى لحذفه نهائيًا" : "احذف الخبر"}
        </button>
      )}
    </form>
  );
}
