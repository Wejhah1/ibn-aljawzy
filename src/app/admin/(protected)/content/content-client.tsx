"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Problem, useRun } from "@/components/accounts";
import { NewsSheet, type News } from "@/components/news-form";
import { Sheet } from "@/components/id/controls";
import { Go, Icon, Row, Section, Sq } from "@/components/id/ui";
import { hijriDate } from "@/lib/date";
import { saveHomeAction } from "./actions";

type Home = { hero_title: string; hero_subtitle: string };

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
      {open === "home" && (
        <Sheet label="العبارة أعلى الصفحة" onClose={() => setOpen(null)}>
          <HomeForm home={homepage} onDone={() => done("حُفظ")} />
        </Sheet>
      )}
      {open && open !== "home" && <NewsSheet news={open === "new" ? undefined : open} onClose={(t) => (t ? done(t) : setOpen(null))} />}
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
