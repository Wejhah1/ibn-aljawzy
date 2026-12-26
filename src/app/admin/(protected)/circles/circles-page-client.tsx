"use client";

import { useCallback, useState, useTransition } from "react";
import { toast } from "sonner";
import { circleStyle, fullCircle, circleTitle } from "@/lib/id/circles";
import { nStudents } from "@/lib/id/words";
import { buildWaMeLink } from "@/lib/whatsapp";
import { Arch, circleVars, Go, Icon, Pattern, Row, Shamsa, Sq } from "@/components/id/ui";
import { Seg, Sheet, Switch } from "@/components/id/controls";
import { CircleForm, GroupForm } from "./forms";
import { NamesPaper } from "./names-paper";
import { deleteCircleAction, deleteGroupAction, setCircleRemoteAction, setGlobalRemoteAction } from "./actions";

export interface Group {
  id: string;
  name: string;
  leader_name: string | null;
  leader_phone: string | null;
  color_token: string;
}
export interface Circle extends Group {
  teacher_name: string | null;
  teacher_phone: string | null;
  meeting_url: string | null;
  remote_active: boolean;
}
type View = "card" | "paper" | "edit" | "delete" | "remote";
type Open = { kind: "circle" | "group"; id: string; view: View } | { kind: "newCircle" | "newGroup" | "remoteAll" } | null;

export function CirclesPageClient({
  circles,
  groups,
  currentSeasonId,
  circleCounts,
  groupCounts,
  remoteStudyEnabled: allRemote,
}: {
  circles: Circle[];
  groups: Group[];
  currentSeasonId: string | null;
  circleCounts: Record<string, number>;
  groupCounts: Record<string, number>;
  remoteStudyEnabled: boolean;
}) {
  const [tab, setTab] = useState<"circles" | "groups">("circles");
  const [open, setOpen] = useState<Open>(null);
  const [pending, start] = useTransition();
  const close = useCallback(() => setOpen(null), []);
  const run = (act: () => Promise<{ error?: string }>, said: string) =>
    start(async () => {
      const r = await act().catch(() => ({ error: "تعذّر الاتصال، جرّب مرة أخرى" }));
      if (r?.error) return void toast.error(r.error);
      toast.success(said);
      close();
    });

  const view = open && "view" in open ? open.view : null;
  const to = (v: View) => open && "view" in open && setOpen({ ...open, view: v });
  const circle = open?.kind === "circle" ? circles.find((c) => c.id === open.id) : undefined;
  const group = open?.kind === "group" ? groups.find((g) => g.id === open.id) : undefined;
  const item = circle ?? group;
  const n = circle ? (circleCounts[circle.id] ?? 0) : group ? (groupCounts[group.id] ?? 0) : 0;
  const s = circleStyle(circle?.name);
  const linked = circles.filter((c) => c.meeting_url).length;

  return (
    <main className="pad" style={{ maxWidth: 940 }}>
      <Seg label="العرض" value={tab} onChange={setTab} items={[["circles", "الحلقات"], ["groups", "المجموعات"]] as const} />

      {tab === "circles" ? (
        <>
          <div className="cts mt-4">
            {circles.map((c) => {
              const cs = circleStyle(c.name);
              return (
                <button key={c.id} type="button" className="ct" style={{ background: cs.tint, color: cs.color }} onClick={() => setOpen({ kind: "circle", id: c.id, view: "card" })}>
                  <span className="mi">
                    <Arch w={104} h={112} color="#fff" />
                    <Shamsa i={cs.i} w={66} />
                  </span>
                  <b>{cs.short}</b>
                  <small>{nStudents(circleCounts[c.id] ?? 0)}</small>
                  {(allRemote || c.remote_active) && c.meeting_url && <span className="pill" style={{ background: cs.color, color: "#fff" }}>عن بعد</span>}
                </button>
              );
            })}
            <button type="button" className="ct new" onClick={() => setOpen({ kind: "newCircle" })}>
              <Icon name="زائد" size={34} />
              <b>حلقة جديدة</b>
            </button>
          </div>
          {(linked > 0 || allRemote) && (
            <div className="list mt-5">
              <Row
                start={<Sq icon="اتصال" />}
                title="الدراسة عن بعد للكل"
                sub={allRemote ? "روابط الحلقات ظاهرة لأولياء الأمور" : linked === circles.length ? "لكل حلقة رابط" : `${linked} من ${circles.length} حلقات لها رابط`}
                end={<Switch on={allRemote} label="الدراسة عن بعد لكل الحلقات" disabled={pending} onChange={() => setOpen({ kind: "remoteAll" })} />}
              />
            </div>
          )}
        </>
      ) : (
        <>
          <p className="mt-4">تقسيم آخر للطلاب غير الحلقات، مثل المتقنين. الطالب يكون في حلقته وفي مجموعته معًا.</p>
          <div className="list mt-3">
            {groups.map((g) => (
              <Row
                key={g.id}
                onClick={() => setOpen({ kind: "group", id: g.id, view: "card" })}
                start={<Sq icon="طالب" fg={`var(--color-${g.color_token}-fg)`} bg={`var(--color-${g.color_token}-bg)`} />}
                title={g.name}
                sub={[nStudents(groupCounts[g.id] ?? 0), g.leader_name].filter(Boolean).join("، ")}
                end={<Go />}
              />
            ))}
            <Row onClick={() => setOpen({ kind: "newGroup" })} start={<Sq icon="زائد" />} title="مجموعة جديدة" />
          </div>
        </>
      )}

      {item && view && (
        <Sheet key={view} label={item.name} onClose={close} maxWidth={view === "paper" ? "760px" : undefined}>
          <div style={circle && circleVars(s)}>
            {view === "card" && (
              <>
                {circle ? (
                  <div className="hd relative overflow-hidden rounded-[24px] text-center" style={{ paddingBlock: 20 }}>
                    <Pattern i={s.i} />
                    <Shamsa i={s.i} w={92} tone="w" style={{ marginInline: "auto" }} />
                    <h2 className="mt-2">{fullCircle(circle.name)}</h2>
                    <p>{nStudents(n)}</p>
                  </div>
                ) : (
                  <>
                    <h2>{item.name}</h2>
                    <p>{[nStudents(n), item.leader_name && `القائد: ${item.leader_name}`].filter(Boolean).join("، ")}</p>
                  </>
                )}
                <div className="list mt-4">
                  {circle && (
                    <>
                      <Row
                        start={<Sq icon="معلّم" />}
                        title={circle.teacher_name || "لم يُكتب اسم المعلم"}
                        sub={circle.leader_name ? `القائد: ${circle.leader_name}` : circle.teacher_name ? "معلم الحلقة" : undefined}
                        end={
                          circle.teacher_phone ? (
                            <a href={buildWaMeLink(circle.teacher_phone, "السلام عليكم")} target="_blank" rel="noopener noreferrer" className="btn s t">
                              راسله
                            </a>
                          ) : (
                            !circle.teacher_name && (
                              <button type="button" className="btn s t" onClick={() => to("edit")}>
                                اكتبه
                              </button>
                            )
                          )
                        }
                      />
                      <Row href="/admin/teachers" start={<Sq icon="قفل" />} title="حساب المعلم" sub="ليدخل ويحضّر حلقته" end={<Go />} />
                      <Row href={`/admin/students?circle=${circle.id}`} start={<Sq icon="طالب" />} title="طلابها" end={<Go />} />
                      <Row href={`/admin/plan?circle=${circle.id}`} start={<Sq icon="خطة" />} title="المنهج والتعويض" end={<Go />} />
                    </>
                  )}
                  <Row onClick={() => to("paper")} start={<Sq icon="طباعة" />} title="ورقة الأسماء" sub="للطباعة أو صورة" end={<Go />} />
                  {circle &&
                    (circle.meeting_url ? (
                      <Row
                        start={<Sq icon="اتصال" />}
                        title="الدراسة عن بعد"
                        sub={allRemote ? "مفتوحة لكل الحلقات" : circle.remote_active ? "رابطها ظاهر لأولياء الأمور" : "متوقفة"}
                        end={<Switch on={allRemote || circle.remote_active} label="الدراسة عن بعد" disabled={pending || allRemote} onChange={(v) => (v ? to("remote") : run(() => setCircleRemoteAction(circle.id, false), "توقفت الدراسة عن بعد"))} />}
                      />
                    ) : (
                      <Row onClick={() => to("edit")} start={<Sq icon="اتصال" />} title="الدراسة عن بعد" sub="أضف رابط الاجتماع أولًا" end={<Go />} />
                    ))}
                </div>
                <button type="button" className="btn s w mt-4" onClick={() => to("edit")}>
                  <Icon name="تعديل" size={20} />
                  {circle ? "عدّل الحلقة" : "عدّل المجموعة"}
                </button>
              </>
            )}
            {view === "paper" && (
              <>
                <h2>ورقة الأسماء</h2>
                <NamesPaper kind={circle ? "circle" : "group"} id={item.id} name={item.name} leader={circle ? circle.teacher_name : item.leader_name} />
              </>
            )}
            {view === "edit" &&
              (circle ? (
                <CircleForm circle={circle} seasonId={currentSeasonId} onDone={close} onDelete={() => to("delete")} />
              ) : (
                <GroupForm group={group} existing={groups.length} onDone={close} onDelete={() => to("delete")} />
              ))}
            {view === "remote" && circle && (
              <Ask
                title={`فتح الدراسة عن بعد في ${circleTitle(s.short)}؟`}
                text="يظهر رابط الاجتماع لأولياء أمور طلابها، ويصلهم إشعار الآن."
                yes="افتحها"
                pending={pending}
                onNo={() => to("card")}
                onYes={() => run(() => setCircleRemoteAction(circle.id, true), "فُتحت الدراسة عن بعد")}
              />
            )}
            {view === "delete" && (
              <Ask
                title={circle ? `حذف حلقة ${s.short}؟` : `حذف مجموعة ${item.name}؟`}
                text={`${n ? `فيها ${nStudents(n)}. لا يُحذفون، لكن يبقون بلا ${circle ? "حلقة" : "مجموعة"}. ` : ""}لا يمكن التراجع عن الحذف.`}
                yes="احذفها"
                red
                pending={pending}
                onNo={() => to("edit")}
                onYes={() => run(() => (circle ? deleteCircleAction : deleteGroupAction)(item.id), "حُذفت")}
              />
            )}
          </div>
        </Sheet>
      )}
      {open?.kind === "newCircle" && (
        <Sheet label="حلقة جديدة" onClose={close}>
          <CircleForm seasonId={currentSeasonId} onDone={close} />
        </Sheet>
      )}
      {open?.kind === "newGroup" && (
        <Sheet label="مجموعة جديدة" onClose={close}>
          <GroupForm existing={groups.length} onDone={close} />
        </Sheet>
      )}
      {open?.kind === "remoteAll" && (
        <Sheet label="الدراسة عن بعد" onClose={close} maxWidth="440px">
          <Ask
            title={allRemote ? "إيقاف الدراسة عن بعد؟" : "فتح الدراسة عن بعد لكل الحلقات؟"}
            text={allRemote ? "تختفي الروابط من صفحة ولي الأمر، إلا حلقة فتحتها وحدها." : "يظهر رابط كل حلقة لأولياء أمور طلابها، ويصلهم إشعار الآن."}
            yes={allRemote ? "أوقفها" : "افتحها"}
            pending={pending}
            onNo={close}
            onYes={() => run(() => setGlobalRemoteAction(!allRemote), allRemote ? "توقفت الدراسة عن بعد" : "فُتحت الدراسة عن بعد")}
          />
        </Sheet>
      )}
    </main>
  );
}

function Ask({ title, text, yes, red, pending, onYes, onNo }: { title: string; text: string; yes: string; red?: boolean; pending: boolean; onYes: () => void; onNo: () => void }) {
  return (
    <>
      <h2>{title}</h2>
      <p className="mt-1">{text}</p>
      <div className="mt-5 flex gap-2.5">
        <button type="button" className={`btn flex-1${red ? " r" : ""}`} disabled={pending} onClick={onYes}>
          {pending ? "لحظة" : yes}
        </button>
        <button type="button" className="btn s flex-1" onClick={onNo}>
          رجوع
        </button>
      </div>
    </>
  );
}
