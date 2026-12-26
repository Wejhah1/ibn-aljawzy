"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import type { Application } from "@/lib/registration";
import { CLOSE } from "@/lib/registration-options";
import { circleStyle, fullCircle, circleTitle } from "@/lib/id/circles";
import { count, firstName, shortName } from "@/lib/id/words";
import { hijriDateTime } from "@/lib/date";
import { buildWaMeLink } from "@/lib/whatsapp";
import { Art, Head, Icon, Section, ShamsaSmall } from "@/components/id/ui";
import { Chips, Sheet } from "@/components/id/controls";
import { HeadTools } from "@/components/layout/head-tools";
import { acceptApplicationAction, closeRegistrationAction, declineApplicationAction, openRegistrationAction } from "./actions";

type App = Application & { key: string };
interface Props {
  circles: { id: string; name: string }[];
  open: { url: string; token: string; choose: boolean; circles: { id: string; name: string }[]; until: string } | null;
  apps: App[];
  trial: boolean;
}

/** الحلقة التي طلبها، ولو تغيّر رقمها مع موسم جديد */
const wanted = (a: App, c: { id: string; name: string }) => a.wants?.id === c.id || a.wants?.name === c.name;

/** يفتح التسجيل أو يعدّله: بحلقة أو بلا حلقة، ومتى يُغلق */
function Setup({ circles, now, pending, onSave }: { circles: Props["circles"]; now?: NonNullable<Props["open"]>; pending: boolean; onSave: (ids: string[] | null, days: number) => void }) {
  const [choose, setChoose] = useState(now?.choose ?? false);
  const [sel, setSel] = useState<Set<string>>(new Set((now?.choose ? now.circles : circles).map((c) => c.id)));
  const [days, setDays] = useState<number>(now ? 0 : 7);
  const none = choose && !sel.size;
  return (
    <div className="grid gap-5">
      <div className="grid gap-2.5" role="radiogroup" aria-label="الحلقة في التسجيل">
        {([[false, "بدون اختيار الحلقة", "أنت تختار حلقته عند القبول"], [true, "ولي الأمر يختار الحلقة", "تظهر له الحلقات بشعاراتها"]] as const).map(([v, t, d]) => (
          <button key={t} type="button" role="radio" aria-checked={choose === v} className="wcard flex items-center gap-3 text-start" style={choose === v ? { boxShadow: "inset 0 0 0 2.5px var(--grn)" } : undefined} onClick={() => setChoose(v)}>
            <span className="min-w-0 flex-1">
              <b className="block text-[18px]">{t}</b>
              {d}
            </span>
            <span className="grid size-7 flex-none place-items-center rounded-full" style={choose === v ? { background: "var(--grn)", color: "#fff" } : { boxShadow: "inset 0 0 0 2px #b9ccbc" }}>
              {choose === v && <Icon name="صح" size={18} />}
            </span>
          </button>
        ))}
      </div>
      {choose && (
        <div>
          <b>يختار من هذه الحلقات</b>
          <div className="tiles mt-2">
            {circles.map((c) => {
              const s = circleStyle(c.name);
              const on = sel.has(c.id);
              return (
                <button
                  key={c.id}
                  type="button"
                  className="tile"
                  aria-pressed={on}
                  style={on ? { background: s.color, color: "#fff" } : undefined}
                  onClick={() =>
                    setSel((x) => {
                      const n = new Set(x);
                      if (!n.delete(c.id)) n.add(c.id);
                      return n;
                    })
                  }
                >
                  <ShamsaSmall i={s.i} w={32} tone={on ? "w" : "c"} />
                  <span>{s.short}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}
      <div className="min-w-0">
        <b>متى يُغلق وحده؟</b>
        <Chips label="موعد الإغلاق" items={[...(now ? [[0, "كما هو"] as const] : []), ...CLOSE.map(([t, d]) => [d as number, `بعد ${t}`] as const)]} value={days} onChange={setDays} />
      </div>
      <button type="button" className="btn w" disabled={none || pending} onClick={() => onSave(choose ? circles.filter((c) => sel.has(c.id)).map((c) => c.id) : null, days)}>
        {none ? "اختر حلقة أو أكثر" : now ? "احفظ" : "افتح التسجيل وأنشئ الرابط"}
      </button>
    </div>
  );
}

export function RegistrationClient({ circles, open, apps, trial }: Props) {
  const [pending, start] = useTransition();
  const [edit, setEdit] = useState(false);
  const [accept, setAccept] = useState<App | null>(null);
  const [closing, setClosing] = useState(false);
  const run = (act: () => Promise<{ error?: string }>, said: string, after?: () => void) =>
    start(async () => {
      const r = await act().catch(() => ({ error: "تعذّر الاتصال، جرّب مرة أخرى" }));
      if (r.error) return void toast.error(r.error);
      toast.success(said);
      after?.();
    });
  const got = open ? apps.filter((a) => a.token === open.token).length : 0;
  const fresh = apps.filter((a) => a.status === "new");
  const old = apps.filter((a) => a.status !== "new").slice(0, 30);
  const share = async () => {
    if (!open) return;
    const text = `سجّل ابنك في حلقات مجمع الطرباق القرآني: ${open.url}`;
    if (navigator.share && matchMedia("(pointer: coarse)").matches) await navigator.share({ text }).catch(() => {});
    else window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noopener");
  };

  return (
    <>
      <Head title="التسجيل" sub={open ? `مفتوح حتى ${open.until}` : "مغلق، ولا يراه أحد"} actions={<HeadTools />} />
      <main className="pad">
        <div className="two">
          <div className="grid content-start gap-[26px]">
            {open ? (
              <div className="coin">
                <div className="bgs">
                  <Art k="SH2" w={280} />
                </div>
                <span className="block">{got ? "وصل" : "التسجيل مفتوح"}</span>
                <b className="text-[40px] leading-tight" style={{ color: "var(--gold)" }}>
                  {got ? count(got, "طلب واحد", "طلبان", "طلبات", "طلبًا") : "لم يصل طلب بعد"}
                </b>
                <p>{!open.choose ? "بلا اختيار حلقة، وأنت توزّعهم عند القبول" : open.circles.length === circles.length ? "ولي الأمر يختار من كل الحلقات" : `ولي الأمر يختار من: ${open.circles.map((c) => circleStyle(c.name).short).join("، ")}`}</p>
                <p dir="ltr" className="my-3 overflow-x-auto rounded-xl bg-white/10 px-3 py-2 text-left text-[14px] whitespace-nowrap">
                  {open.url}
                </p>
                <div className="grid grid-cols-2 gap-2.5">
                  <button type="button" className="btn g" onClick={share}>
                    <Icon name="إرسال" size={20} />
                    أرسله
                  </button>
                  <button type="button" className="btn s" onClick={() => navigator.clipboard.writeText(open.url).then(() => toast.success("نُسخ الرابط"), () => toast.error("انسخه من الشاشة"))}>
                    انسخه
                  </button>
                </div>
                <div className="mt-3 flex flex-wrap justify-between gap-x-4">
                  <a href={open.url} target="_blank" rel="noreferrer" className="lnk text-white!">
                    شاهده كما يراه الأب
                  </a>
                  <button type="button" className="lnk text-white!" onClick={() => setEdit(true)}>
                    عدّله
                  </button>
                  <button type="button" className="lnk text-white!" onClick={() => setClosing(true)}>
                    أغلق التسجيل
                  </button>
                </div>
              </div>
            ) : (
              <Section title="افتح التسجيل">
                <Setup circles={circles} pending={pending} onSave={(ids, days) => run(() => openRegistrationAction(ids, days), "فُتح التسجيل، وهذا رابطه")} />
              </Section>
            )}
          </div>
          <div className="grid content-start gap-[26px]">
            <Section title={fresh.length ? `طلبات تنتظر ردك، ${fresh.length}` : "طلبات التسجيل"}>
              {fresh.length ? (
                <div className="grid gap-2.5">
                  {fresh.map((a) => (
                    <div key={a.key} className="wcard">
                      <b className="text-[19px]">{a.name}</b>
                      <p>
                        عمره {a.age}، ويحفظ {a.memorized}
                      </p>
                      <small>
                        <span dir="ltr">{a.phone}</span>
                        {a.verified !== undefined && (a.verified ? "، مؤكد برمز" : "، لم يُؤكد برمز")}، {hijriDateTime(a.at)}
                      </small>
                      {a.wants && (
                        <span className="mt-2 flex items-center gap-2 font-bold" style={{ color: circleStyle(a.wants.name).color }}>
                          <ShamsaSmall i={circleStyle(a.wants.name).i} w={28} />
                          يريد {circleTitle(circleStyle(a.wants.name).short)}
                        </span>
                      )}
                      <div className="mt-3 flex gap-2.5">
                        <button type="button" className="btn flex-1" onClick={() => setAccept(a)}>
                          اقبله
                        </button>
                        <button type="button" className="btn s flex-1" disabled={pending} onClick={() => run(() => declineApplicationAction(a.key), `اعتُذر من ${firstName(a.name)}`)}>
                          اعتذر
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="wcard text-center">{open ? "لم يصل طلب بعد. أرسل الرابط في مجموعة الحي." : "تظهر هنا الطلبات بعد أن تفتح التسجيل."}</p>
              )}
            </Section>
            {old.length > 0 && (
              <Section title="رددت عليهم">
                <div className="list">
                  {old.map((a) => (
                    <div key={a.key} className="li">
                      <span className="x">
                        <b>{shortName(a.name)}</b>
                        <small>{a.status === "accepted" ? `قُبل في ${circleStyle(a.circle).short}` : "اعتُذر منه"}</small>
                      </span>
                      {!trial && (
                        <a
                          className="lnk"
                          target="_blank"
                          rel="noreferrer"
                          href={buildWaMeLink(
                            a.phone,
                            a.status === "accepted"
                              ? `السلام عليكم. قُبل ${firstName(a.name)} في ${circleTitle(fullCircle(a.circle))} بمجمع الطرباق القرآني. ننتظره بعد صلاة العصر بإذن الله.`
                              : `السلام عليكم. نشكر لكم رغبتكم في تسجيل ${firstName(a.name)} في مجمع الطرباق القرآني. اكتمل العدد هذه المرة، ونسعد به في التسجيل القادم بإذن الله.`
                          )}
                        >
                          أخبر والده
                        </a>
                      )}
                    </div>
                  ))}
                </div>
              </Section>
            )}
          </div>
        </div>
      </main>
      {edit && open && (
        <Sheet label="تعديل التسجيل" onClose={() => setEdit(false)}>
          <h2 className="mb-1">تعديل التسجيل</h2>
          <p className="mb-4">الرابط الذي أرسلته يبقى كما هو.</p>
          <Setup circles={circles} now={open} pending={pending} onSave={(ids, days) => run(() => openRegistrationAction(ids, days), "حُفظ", () => setEdit(false))} />
        </Sheet>
      )}
      {accept && (
        <Sheet label="قبول الطالب" onClose={() => setAccept(null)}>
          <b className="text-[22px]">في أي حلقة {firstName(accept.name)}؟</b>
          {accept.wants && <p className="mt-1">اختار ولي أمره {circleTitle(circleStyle(accept.wants.name).short)}.</p>}
          <div className="tiles mt-3">
            {circles.map((c) => (
              <button key={c.id} type="button" className="tile" disabled={pending} style={wanted(accept, c) ? { background: circleStyle(c.name).tint, boxShadow: `inset 0 0 0 2.5px ${circleStyle(c.name).color}` } : undefined} onClick={() => run(() => acceptApplicationAction(accept.key, c.id), trial ? "قُبل في التجربة، ولم يُضف طالب حقيقي" : `أُضيف ${firstName(accept.name)} إلى الحلقة`, () => setAccept(null))}>
                <ShamsaSmall i={circleStyle(c.name).i} w={32} />
                <span>{circleStyle(c.name).short}</span>
              </button>
            ))}
          </div>
        </Sheet>
      )}
      {closing && (
        <Sheet label="إغلاق التسجيل" onClose={() => setClosing(false)} maxWidth="440px">
          <b className="text-[22px]">إغلاق التسجيل؟</b>
          <p className="mt-1">من يفتح الرابط بعدها يرى أن التسجيل مغلق. الطلبات التي وصلت تبقى عندك.</p>
          <div className="mt-5 flex gap-2.5">
            <button type="button" className="btn flex-1" disabled={pending} onClick={() => run(closeRegistrationAction, "أُغلق التسجيل", () => setClosing(false))}>
              أغلقه
            </button>
            <button type="button" className="btn s flex-1" onClick={() => setClosing(false)}>
              رجوع
            </button>
          </div>
        </Sheet>
      )}
    </>
  );
}
