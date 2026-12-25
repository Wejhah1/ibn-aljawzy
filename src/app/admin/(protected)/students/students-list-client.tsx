"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { circleStyle, sortCircles } from "@/lib/id/circles";
import { fmt, nDaysA, nStudents, nStudentsA } from "@/lib/id/words";
import { toEnglishDigits } from "@/lib/text";
import { Art, circleVars, Head, Icon, Row, ShamsaSmall, Sq } from "@/components/id/ui";
import { Chips, Seg, Sheet } from "@/components/id/controls";
import { HeadTools } from "@/components/layout/head-tools";
import { bulkDeleteStudentsAction, bulkDropoutAction, bulkTransferStudentsAction } from "./actions";

interface StudentRow {
  id: string;
  code: string;
  name: string;
  phone: string;
  active: boolean;
  circleId: string | null;
  circle: string | null;
  group: string | null;
  points: number;
  missed: number;
  unread: boolean;
}
interface Named {
  id: string;
  name: string;
}
type Bulk = "move" | "out" | "delete";

/** كل الطلاب في صفحة واحدة، والبحث والتصفية فيها فوريان بلا طلب من الخادم. الضغط على الطالب يفتح ملفه. */
export function StudentsListClient({ rows, circles, groups, initial }: { rows: StudentRow[]; circles: Named[]; groups: Named[]; initial: { q: string; circle: string } }) {
  const [query, setQuery] = useState(initial.q);
  // "" كل المنتظمين، و out المنقطعون، وغيرهما معرّف حلقة
  const [circle, setCircle] = useState(initial.circle);
  const [picking, setPicking] = useState(false);
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [bulk, setBulk] = useState<Bulk | null>(null);

  const sorted = useMemo(() => sortCircles(circles), [circles]);
  const active = useMemo(() => rows.filter((r) => r.active), [rows]);
  const gone = rows.length - active.length;
  const q = toEnglishDigits(query).trim();
  const digits = q.replace(/\D/g, "").replace(/^(966|0)/, "");
  // البحث يشمل الجميع، فلا يضيع طالب في حلقة أخرى
  const shown = q
    ? rows.filter((r) => r.name.includes(q) || r.code.includes(q) || (digits.length > 3 && r.phone.includes(digits)))
    : circle === "out"
      ? rows.filter((r) => !r.active)
      : circle
        ? active.filter((r) => r.circleId === circle)
        : active;
  const style = circleStyle(sorted.find((c) => c.id === circle)?.name);
  const all = shown.length > 0 && shown.every((r) => sel.has(r.id));

  const stop = () => {
    setPicking(false);
    setSel(new Set());
    setBulk(null);
  };
  const toggle = (id: string) =>
    setSel((s) => {
      const n = new Set(s);
      if (!n.delete(id)) n.add(id);
      return n;
    });
  const show = (v: string) => {
    setCircle(v);
    setQuery("");
    setSel(new Set());
    window.history.replaceState(null, "", v === "out" ? "/admin/students?status=dropped_out" : v ? `/admin/students?circle=${v}` : "/admin/students");
  };

  return (
    <div className="flex flex-1 flex-col" style={circle && !q ? circleVars(style) : undefined}>
      <Head title="الطلاب" sub={`${nStudents(active.length)} في ${sorted.length} حلقات`} i={q ? -1 : style.i} actions={<HeadTools search={false} />} />
      <main className="pad">
        <div className="flex gap-2">
          <label className="srch flex-1">
            <Icon name="بحث" size={20} />
            <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="الاسم أو الرقم أو الجوال" enterKeyHint="search" />
          </label>
          <Link href="/admin/students/new" className="btn px-4!" style={{ borderRadius: 18 }}>
            <Icon name="زائد" size={20} />
            جديد
          </Link>
        </div>
        <div className="mt-3">
          <Chips
            label="الحلقة"
            value={q ? null : circle}
            onChange={show}
            items={[
              ["", "الكل"] as const,
              ...sorted.map((c) => {
                const s = circleStyle(c.name);
                return [
                  c.id,
                  <span key="x" className="flex items-center gap-1.5">
                    <ShamsaSmall i={s.i} w={22} tone={c.id === circle && !q ? "w" : "c"} />
                    {s.short}
                  </span>,
                ] as const;
              }),
              ...(gone ? [["out", `المنقطعون (${gone})`] as const] : []),
            ]}
          />
        </div>
        <div className="my-1.5 flex items-center justify-between gap-3">
          <b>{picking && sel.size ? `اخترت ${nStudentsA(sel.size)}` : nStudents(shown.length)}</b>
          <span className="flex gap-4">
            {picking && shown.length > 0 && (
              <button type="button" className="lnk" onClick={() => setSel(all ? new Set() : new Set(shown.map((r) => r.id)))}>
                {all ? "ألغِ الكل" : "اختر الكل"}
              </button>
            )}
            <button type="button" className="lnk" onClick={() => (picking ? stop() : setPicking(true))}>
              {picking ? "تم" : "اختيار"}
            </button>
          </span>
        </div>

        {shown.length === 0 ? (
          <p className="wcard text-center">{q ? "لا يوجد طالب بهذا الاسم أو الرقم." : "لا يوجد طلاب هنا بعد."}</p>
        ) : (
          <div className="list">
            {shown.map((r) => {
              const on = sel.has(r.id);
              const start = <ShamsaSmall i={circleStyle(r.circle).i} w={36} />;
              const sub = [
                !r.active && "منقطع",
                (!circle || q) && (r.circle ? circleStyle(r.circle).short : "بلا حلقة"),
                r.missed > 0 && `غاب ${nDaysA(r.missed)}`,
              ].filter(Boolean);
              const title = (
                <>
                  {r.name}
                  {r.unread && (
                    <span className="pill ms-2" style={{ background: "var(--ambl)", color: "var(--amb)" }}>
                      رسالة
                    </span>
                  )}
                </>
              );
              return picking ? (
                <button key={r.id} type="button" className="li" aria-pressed={on} onClick={() => toggle(r.id)} style={on ? { background: "var(--l)" } : undefined}>
                  {start}
                  <span className="x">
                    <b>{title}</b>
                    <small>{sub.join("، ") || `رقم ${r.code}`}</small>
                  </span>
                  <span className="ck" data-on={on || undefined}>
                    {on && <Icon name="صح" size={20} />}
                  </span>
                </button>
              ) : (
                <Row
                  key={r.id}
                  href={`/admin/students/${r.id}`}
                  start={start}
                  title={title}
                  sub={sub.join("، ") || `رقم ${r.code}`}
                  end={
                    <span className="flex items-center gap-1.5 font-bold">
                      {fmt(r.points)}
                      <Art k="COIN" w={22} />
                    </span>
                  }
                />
              );
            })}
          </div>
        )}
        {picking && sel.size > 0 && (
          <div className="footb">
            <button type="button" className="btn" onClick={() => setBulk("move")}>
              نقل
            </button>
            <button type="button" className="btn s" onClick={() => setBulk("out")}>
              انقطاع
            </button>
            <button type="button" className="btn r" onClick={() => setBulk("delete")}>
              حذف
            </button>
          </div>
        )}
      </main>
      {bulk && <BulkSheet kind={bulk} ids={[...sel]} circles={sorted} groups={groups} onClose={() => setBulk(null)} onDone={stop} />}
    </div>
  );
}

function BulkSheet({ kind, ids, circles, groups, onClose, onDone }: { kind: Bulk; ids: string[]; circles: Named[]; groups: Named[]; onClose: () => void; onDone: () => void }) {
  const router = useRouter();
  const [to, setTo] = useState<"circle" | "group">("circle");
  const [reason, setReason] = useState("");
  const [sure, setSure] = useState(false);
  const [busy, setBusy] = useState(false);
  const who = nStudentsA(ids.length);

  const run = async (work: () => Promise<{ error?: string } | void>, done: string) => {
    setBusy(true);
    const res = await work().catch(() => ({ error: "تعذّر الاتصال، جرّب مرة أخرى" }));
    setBusy(false);
    if (res?.error) return void toast.error(res.error);
    toast.success(done);
    onDone();
    router.refresh();
  };

  if (kind === "move")
    return (
      <Sheet label="نقل الطلاب" onClose={onClose}>
        <h2 className="mb-3">إلى أين تنقل {who}؟</h2>
        {groups.length > 0 && <Seg items={[["circle", "حلقة"], ["group", "مجموعة"]] as const} value={to} onChange={setTo} label="الوجهة" />}
        <div className="list mt-3" style={busy ? { opacity: 0.5, pointerEvents: "none" } : undefined}>
          {(to === "circle" ? circles : groups).map((o) => (
            <Row
              key={o.id}
              start={to === "circle" ? <ShamsaSmall i={circleStyle(o.name).i} w={34} /> : <Sq icon="حلقة" />}
              title={to === "circle" ? circleStyle(o.name).short : o.name}
              onClick={() => run(() => bulkTransferStudentsAction(ids, to, o.id), `نُقل ${nStudents(ids.length)}`)}
            />
          ))}
        </div>
      </Sheet>
    );
  const del = kind === "delete";
  return (
    <Sheet label={del ? "حذف الطلاب" : "انقطاع الطلاب"} onClose={onClose}>
      <h2 className="mb-2">{del ? `حذف ${who} نهائيًا؟` : `تسجيل انقطاع ${who}؟`}</h2>
      <p className="mb-4">{del ? "يُحذف حضورهم ونقاطهم وأوسمتهم معهم، ولا يمكن التراجع." : "يخرجون من الحضور والقوائم، وتستطيع إرجاعهم لاحقًا من ملفاتهم."}</p>
      {del ? (
        <label className="mb-4 flex min-h-11 items-center gap-3 font-bold">
          <input type="checkbox" checked={sure} onChange={(e) => setSure(e.target.checked)} className="h-6 w-6 accent-[var(--red)]" />
          أفهم أن الحذف نهائي
        </label>
      ) : (
        <label className="fld mb-4">
          السبب، إن وُجد
          <input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={200} />
        </label>
      )}
      <div className="flex gap-2.5">
        <button type="button" className="btn s flex-1" onClick={onClose}>
          إلغاء
        </button>
        <button
          type="button"
          className="btn flex-1"
          style={{ background: "var(--red)" }}
          disabled={busy || (del && !sure)}
          onClick={() => (del ? run(() => bulkDeleteStudentsAction(ids), `حُذف ${nStudents(ids.length)}`) : run(() => bulkDropoutAction(ids, reason), "سُجّل الانقطاع"))}
        >
          {busy ? "لحظة" : del ? "احذف" : "سجّل الانقطاع"}
        </button>
      </div>
    </Sheet>
  );
}
