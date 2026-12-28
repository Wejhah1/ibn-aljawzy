"use client";

import { useState } from "react";
import { toast } from "sonner";
import { NewsSheet } from "@/components/news-form";
import { Icon } from "@/components/id/ui";
import { FrameMaker, savePhoto } from "./frame-maker";

/** إطارات الصور: تُحفظ في الجهاز، أو تُنشر خبرًا في الموقع */
export function FramesClient() {
  const [news, setNews] = useState<{ photo: Blob; title: string } | null>(null);
  return (
    <main className="pad">
      <FrameMaker
        support
        actions={(make, { id, title }) => (
          <>
            <button type="button" className="btn" onClick={async () => { const b = await make(); if (b) await savePhoto(b, `altarbaq-${id}.jpg`); }}>
              احفظها
            </button>
            <button type="button" className="btn g col-span-2" onClick={async () => { const photo = await make(); if (photo) setNews({ photo, title }); }}>
              <Icon name="خبر" size={20} />
              انشرها خبرًا في الموقع
            </button>
          </>
        )}
      />
      {news && (
        <NewsSheet
          photo={news.photo}
          title={news.title}
          onClose={(t) => {
            if (t) toast.success(t);
            setNews(null);
          }}
        />
      )}
    </main>
  );
}
