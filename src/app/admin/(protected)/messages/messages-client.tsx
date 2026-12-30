"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { circleStyle } from "@/lib/id/circles";
import { hijriDateTime } from "@/lib/date";
import { toEnglishDigits } from "@/lib/text";
import { Go, Head, Icon, Row, ShamsaSmall } from "@/components/id/ui";
import { Seg, Sheet } from "@/components/id/controls";
import { StudentPicker, type PickStudent } from "@/components/id/student-picker";
import { HeadTools } from "@/components/layout/head-tools";
import { useWaPulse } from "@/components/wa-chat";

export interface Chat {
  id: string;
  code: string;
  name: string;
  circle: string | null;
  /** آخر رسالة في المحادثة */
  message: string;
  ours: boolean;
  at: string;
  unread: number;
}
const NONE: ReadonlySet<string> = new Set();

/** كل المحادثات مع أولياء الأمور، والأحدث أولًا */
export function MessagesClient({ chats, students, failed, live }: { chats: Chat[]; students: PickStudent[]; failed: boolean; live: boolean }) {
  const router = useRouter();
  useWaPulse(live);
  const [query, setQuery] = useState("");
  const [only, setOnly] = useState<"all" | "new">("all");
  const [picking, setPicking] = useState(false);
  const fresh = chats.filter((c) => c.unread).length;
  const q = toEnglishDigits(query).trim();
  // قُرئت كلها والتصفية مفتوحة: نعود إلى الكل
  const shown = q ? chats.filter((c) => c.name.includes(q) || c.code.includes(q)) : only === "new" && fresh ? chats.filter((c) => c.unread) : chats;

  return (
    <>
      <Head title="الرسائل" sub="بينكم وبين أولياء الأمور" actions={<HeadTools search={false} />} />
      <main className="pad" style={{ maxWidth: 820 }}>
        <div className="flex gap-2">
          <label className="srch flex-1">
            <Icon name="بحث" size={20} />
            <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="اسم الطالب أو رقمه" aria-label="ابحث في المحادثات" enterKeyHint="search" />
          </label>
          <button type="button" className="btn px-4!" style={{ borderRadius: 18 }} onClick={() => setPicking(true)}>
            <Icon name="زائد" size={20} />
            جديدة
          </button>
        </div>
        {fresh > 0 && !q && (
          <div className="mt-3">
            <Seg label="المحادثات" value={only} onChange={setOnly} items={[["all", "الكل"], ["new", `لم تُقرأ (${fresh})`]] as const} />
          </div>
        )}
        <div className="mt-3.5">
          {shown.length ? (
            <div className="list">
              {shown.map((c) => (
                <Row
                  key={c.id}
                  href={`/admin/messages/${c.id}`}
                  start={<ShamsaSmall i={circleStyle(c.circle).i} w={36} />}
                  title={c.name}
                  sub={
                    <>
                      <span className="line-clamp-1" style={c.unread ? { color: "var(--deep)", fontWeight: 700 } : undefined}>
                        {c.ours && "الإدارة: "}
                        {c.message}
                      </span>
                      {hijriDateTime(c.at)}
                    </>
                  }
                  end={
                    c.unread ? (
                      <span className="pill" style={{ background: "var(--gold)", color: "var(--deep)" }} aria-label={`لم تُقرأ: ${c.unread}`}>
                        {c.unread}
                      </span>
                    ) : (
                      <Go />
                    )
                  }
                />
              ))}
            </div>
          ) : (
            <p className="wcard text-center">{failed ? "تعذّر تحميل الرسائل، حدّث الصفحة." : q ? "لا محادثة مع ولي أمر طالب بهذا الاسم أو الرقم." : "لا رسائل بعد. اضغط «جديدة» لتكتب لولي أمر."}</p>
          )}
        </div>
      </main>
      {picking && (
        <Sheet label="رسالة جديدة" onClose={() => setPicking(false)}>
          <h2 className="mb-3">لولي أمر من تكتب؟</h2>
          <StudentPicker students={students} selected={NONE} onToggle={(id) => router.push(`/admin/messages/${id}`)} onWhite />
        </Sheet>
      )}
    </>
  );
}
