"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { SeasonWizard } from "./season-wizard";
import { SeasonEdit } from "./season-edit";
import { HolidayManagerModal } from "./holiday-manager-modal";
import { setCurrentSeasonAction, archiveSeasonAction, deleteSeasonPermanentlyAction } from "./actions";
import { Plus } from "lucide-react";
import { hijriDate } from "@/lib/date";

export interface Season {
  id: string;
  name: string;
  start_date: string;
  end_date: string;
  status: "current" | "archived";
  carry_over_points: boolean;
  weekly_off_days: number[];
}

export function SeasonsPageClient({ seasons, dayCounts }: { seasons: Season[]; dayCounts: Record<string, number> }) {
  const [wizardOpen, setWizardOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const [editing, setEditing] = useState<Season | null>(null);
  const [deleteSeason, setDeleteSeason] = useState<Season | null>(null);
  const [holidaySeason, setHolidaySeason] = useState<Season | null>(null);
  const hasCurrentSeason = seasons.some((s) => s.status === "current");

  const act = (ask: string, done: string, run: () => Promise<{ error?: string }>) => {
    if (!window.confirm(ask)) return;
    setEditing(null);
    startTransition(async () => {
      const r = await run().catch(() => ({ error: "x" }));
      toast(r.error ? "تعذّر التنفيذ، حاول مرة أخرى" : done);
    });
  };

  return (
    <main className="mx-auto max-w-[760px] space-y-(--space-3) p-(--space-4) md:p-(--space-8)">
      {seasons.length === 0 && <p className="rounded-(--radius-lg) bg-white p-(--space-5) text-ink-muted">لا توجد مواسم بعد. أنشئ أول موسم لبدء تسجيل الحضور والنقاط.</p>}
      {seasons.map((s) => (
        <article key={s.id} className="rounded-(--radius-lg) bg-white p-(--space-5)">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="min-w-0 break-words">{s.name}</h2>
            <Badge tone={s.status === "current" ? "success" : "neutral"}>{s.status === "current" ? "الموسم الحالي" : "مؤرشف"}</Badge>
          </div>
          <p className="mt-1 text-[15px] text-ink-muted">
            من {hijriDate(s.start_date)} إلى {hijriDate(s.end_date)}
          </p>
          <p className="text-[15px] text-ink-muted">أيام الدراسة: {dayCounts[s.id] ?? 0}</p>
          <div className="mt-(--space-4) flex flex-wrap gap-2">
            <Button size="sm" onClick={() => setEditing(s)}>
              تعديل
            </Button>
            <Button size="sm" variant="secondary" onClick={() => setHolidaySeason(s)}>
              الأيام والعطل
            </Button>
            {s.status !== "current" && (
              <Button
                size="sm"
                variant="outline"
                disabled={pending}
                onClick={() => act(`يصبح «${s.name}» هو الموسم الحالي${hasCurrentSeason ? "، ويُؤرشف الموسم الحالي الآن" : ""}. متابعة؟`, "تغيّر الموسم الحالي", () => setCurrentSeasonAction(s.id))}
              >
                اجعله الحالي
              </Button>
            )}
          </div>
        </article>
      ))}
      <Button variant="outline" className="w-full" onClick={() => setWizardOpen(true)}>
        <Plus size={18} /> موسم جديد
      </Button>

      {wizardOpen && <SeasonWizard onClose={() => setWizardOpen(false)} hasCurrentSeason={hasCurrentSeason} />}
      {editing && (
        <SeasonEdit
          season={editing}
          onClose={() => setEditing(null)}
          onArchive={
            editing.status === "current"
              ? () => act(`أرشفة «${editing.name}» توقف التحضير والنقاط حتى تختار موسمًا آخر. متابعة؟`, "أُرشف الموسم", () => archiveSeasonAction(editing.id))
              : undefined
          }
          onDelete={() => {
            setDeleteSeason(editing);
            setEditing(null);
          }}
        />
      )}
      {holidaySeason && (
        <HolidayManagerModal
          seasonId={holidaySeason.id}
          seasonName={holidaySeason.name}
          startDate={holidaySeason.start_date}
          endDate={holidaySeason.end_date}
          onClose={() => setHolidaySeason(null)}
        />
      )}
      {deleteSeason && (
        <DeleteSeasonModal
          season={deleteSeason}
          onCancel={() => setDeleteSeason(null)}
          onConfirm={async () => {
            const r = await deleteSeasonPermanentlyAction(deleteSeason.id).catch(() => ({ error: "x" }));
            toast(r.error ? "تعذّر الحذف. الحذف للمدير فقط" : "حُذف الموسم");
            setDeleteSeason(null);
          }}
        />
      )}
    </main>
  );
}

function DeleteSeasonModal({
  season,
  onCancel,
  onConfirm,
}: {
  season: Season;
  onCancel: () => void;
  onConfirm: () => Promise<void>;
}) {
  const [confirmed, setConfirmed] = useState(false);
  const [pending, setPending] = useState(false);

  return (
    <Modal title="حذف الموسم نهائياً" onClose={onCancel}>
      <div className="space-y-(--space-4)">
        <div className="rounded-(--radius-sm) bg-danger-soft border border-danger px-(--space-3) py-(--space-3) text-[13px] font-semibold text-danger">
          سيتم حذف موسم &quot;{season.name}&quot; وكل ما يخصه — أيام البرنامج، الحضور، النقاط، التسجيلات، الحلقات المرتبطة به —
          نهائياً من قاعدة البيانات. هذا الإجراء لا يمكن التراجع عنه (بخلاف الأرشفة).
        </div>
        <label className="flex items-center gap-(--space-2) text-sm font-semibold text-ink">
          <input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} className="h-5 w-5" />
          أفهم أن هذا الحذف نهائي ولا يمكن التراجع عنه
        </label>
        <div className="flex justify-end gap-(--space-2)">
          <Button type="button" variant="ghost" onClick={onCancel}>
            إلغاء
          </Button>
          <Button
            type="button"
            variant="danger"
            disabled={!confirmed || pending}
            onClick={async () => {
              setPending(true);
              await onConfirm();
            }}
          >
            {pending ? "جارِ الحذف..." : "حذف نهائياً"}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
