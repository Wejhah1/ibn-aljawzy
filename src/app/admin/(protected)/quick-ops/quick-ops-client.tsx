"use client";

import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Card, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import dynamic from "next/dynamic";
import {
  searchStudentsAction,
  getStudentQuickCardAction,
  quickMarkAttendanceAction,
  getActiveBadgesAction,
  quickGrantBadgeAction,
  quickSendNoteAction,
  type StudentSearchResult,
  type QuickCardData,
  type QuickBadgeOption,
} from "./actions";
import { awardPointsAction, removePointTransactionsAction, type PointsResult } from "../points/actions";
import { POINT_AMOUNTS, POINT_REASONS_MINUS, POINT_REASONS_PLUS } from "@/lib/points";
import { ScanLine, Search, CheckCircle2, XCircle, Clock, FileWarning, Plus, Minus, Users, MessageCircle, Award, Send, ArrowRight } from "lucide-react";

// مكتبة قراءة الباركود كبيرة، تُحمَّل عند فتح الكاميرا
const BarcodeScannerModal = dynamic(() => import("@/components/scanner/barcode-scanner-modal").then((m) => m.BarcodeScannerModal), { ssr: false });

const ATTENDANCE_OPTIONS: { value: "present" | "late" | "excused" | "absent"; label: string; icon: typeof CheckCircle2; tone: string }[] = [
  { value: "present", label: "حاضر", icon: CheckCircle2, tone: "success" },
  { value: "late", label: "متأخر", icon: Clock, tone: "warning" },
  { value: "excused", label: "بعذر", icon: FileWarning, tone: "info" },
  { value: "absent", label: "غائب", icon: XCircle, tone: "danger" },
];

export function QuickOpsClient() {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<StudentSearchResult[]>([]);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    if (!query.trim()) {
      setResults([]);
      return;
    }
    debounceRef.current = setTimeout(async () => {
      const r = await searchStudentsAction(query);
      setResults(r);
    }, 250);
  }, [query]);

  if (selectedId) {
    return <StudentQuickCard studentId={selectedId} onBack={() => setSelectedId(null)} />;
  }

  return (
    <main className="p-(--space-4) md:p-(--space-8) max-w-[700px] mx-auto pb-24">
      <h1 className="hidden text-[22px] leading-[30px] font-bold text-ink mb-(--space-6)">العمليات السريعة</h1>

      <div className="flex gap-(--space-3) mb-(--space-4)">
        <div className="relative flex-1">
          <Search size={18} className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-faint" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="ابحث بالاسم أو الكود..."
            className="h-14 pr-11 text-base"
            autoFocus
          />
        </div>
        <Button size="icon" className="h-14 w-14 shrink-0" onClick={() => setScannerOpen(true)}>
          <ScanLine size={22} />
        </Button>
      </div>

      <div className="space-y-(--space-2)">
        {results.map((s) => (
          <button
            key={s.id}
            onClick={() => setSelectedId(s.id)}
            className="w-full text-right"
          >
            <Card className="flex items-center gap-(--space-3) hover:bg-surface-sunken transition-colors min-h-[64px]">
              <div className="flex h-11 w-11 items-center justify-center rounded-full bg-brand-soft text-brand-hover font-bold shrink-0">
                {s.full_name.charAt(0)}
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-(--space-2)">
                  <p className="text-sm font-semibold text-ink truncate">{s.full_name}</p>
                  <Badge tone="neutral">#{s.code}</Badge>
                </div>
                {s.circle_name && <p className="text-[12px] text-ink-muted truncate">{s.circle_name}</p>}
              </div>
            </Card>
          </button>
        ))}
        {query && results.length === 0 && (
          <Card>
            <CardDescription>لا نتائج مطابقة.</CardDescription>
          </Card>
        )}
      </div>

      {scannerOpen && (
        <BarcodeScannerModal
          onClose={() => setScannerOpen(false)}
          onDetect={async (code) => {
            setScannerOpen(false);
            const matches = await searchStudentsAction(code);
            const exact = matches.find((m) => m.code === code) ?? matches[0];
            if (exact) setSelectedId(exact.id);
          }}
        />
      )}
    </main>
  );
}

function StudentQuickCard({ studentId, onBack }: { studentId: string; onBack: () => void }) {
  const [data, setData] = useState<QuickCardData | null>(null);
  const [badgeModalOpen, setBadgeModalOpen] = useState(false);
  const [noteModalOpen, setNoteModalOpen] = useState(false);
  const [pointsModalOpen, setPointsModalOpen] = useState(false);
  // عمليات نقاط جارية: لا نأخذ مجموع الخادم إلا بعد آخرها حتى لا يقفز الرقم أثناء الضغط المتتابع
  const pendingPoints = useRef(0);

  useEffect(() => {
    getStudentQuickCardAction(studentId).then(setData);
  }, [studentId]);

  const flash = (msg: string) => toast.success(msg, { id: "quick-ops" });

  const markAttendance = (status: "present" | "late" | "excused" | "absent") => {
    if (!data?.programDayId || data.todayStatus === status) return;
    const previous = data.todayStatus;
    navigator.vibrate?.(8);
    setData((prev) => (prev ? { ...prev, todayStatus: status } : prev));
    quickMarkAttendanceAction(studentId, data.programDayId, status)
      .catch(() => ({ error: "network", data: null }))
      .then((res) => {
        if (res.error) {
          setData((prev) => (prev ? { ...prev, todayStatus: previous } : prev));
          toast.error("تعذّر تسجيل الحضور — تحقق من الشبكة", { id: "quick-ops" });
        } else flash("تم تسجيل الحضور");
      });
  };

  const changePoints = async (delta: number, request: () => Promise<PointsResult>) => {
    setData((prev) => (prev ? { ...prev, totalPoints: prev.totalPoints + delta } : prev));
    pendingPoints.current++;
    const res = await request().catch(() => ({ error: "network", transactionIds: [], totals: {} }) as PointsResult);
    pendingPoints.current--;
    setData((prev) => {
      if (!prev) return prev;
      if (res.error) return { ...prev, totalPoints: prev.totalPoints - delta };
      const serverTotal = res.totals[studentId];
      return pendingPoints.current === 0 && serverTotal !== undefined ? { ...prev, totalPoints: serverTotal } : prev;
    });
    return res;
  };

  const addPoints = async (amount: number, reason?: string) => {
    if (!data?.seasonId) return;
    navigator.vibrate?.(10);
    const res = await changePoints(amount, () => awardPointsAction([studentId], amount, reason));
    if (res.error) {
      toast.error("تعذّر حفظ النقاط — تحقق من الشبكة", { id: "quick-ops" });
      return;
    }
    toast.success(`\u200E${amount > 0 ? "+" : ""}${amount} نقطة${reason ? ` · ${reason}` : ""}`, {
      id: "quick-ops",
      action: {
        label: "تراجع",
        onClick: async () => {
          const undo = await changePoints(-amount, () => removePointTransactionsAction(res.transactionIds));
          toast[undo.error ? "error" : "success"](undo.error ? "تعذّر التراجع" : "تم التراجع", { id: "quick-ops" });
        },
      },
    });
  };
  if (!data) {
    return (
      <main className="p-(--space-4) md:p-(--space-8) max-w-[700px] mx-auto">
        <CardDescription>جارِ التحميل...</CardDescription>
      </main>
    );
  }

  return (
    <main className="p-(--space-4) md:p-(--space-8) max-w-[700px] mx-auto pb-24">
      <button onClick={onBack} className="inline-flex items-center gap-1 text-[13px] font-semibold text-ink-muted hover:text-ink mb-(--space-4)">
        <ArrowRight size={14} /> عودة للبحث
      </button>

      <Card className="mb-(--space-4) shadow-brutal-sm text-center">
        <div className="flex h-20 w-20 items-center justify-center rounded-full bg-brand-soft text-brand-hover font-bold text-3xl mx-auto mb-(--space-3)">
          {data.student.full_name.charAt(0)}
        </div>
        <h2 className="text-[20px] font-bold text-ink">{data.student.full_name}</h2>
        <p className="text-sm text-ink-muted mt-1">
          <Badge tone="neutral">#{data.student.code}</Badge>
          {data.circleName && (
            <span className="mr-2 inline-flex items-center gap-1">
              <Users size={12} /> {data.circleName} {data.groupName ? `· ${data.groupName}` : ""}
            </span>
          )}
        </p>
        <div className="mt-(--space-4) inline-flex items-center gap-2 rounded-(--radius-sm) bg-brand text-on-brand px-(--space-4) py-(--space-2) border-bold border-line-strong shadow-brutal-sm">
          <span className="text-[28px] font-bold">{data.totalPoints}</span>
          <span className="text-sm font-semibold">نقطة</span>
        </div>

        <div className="mt-(--space-4) flex items-center gap-(--space-2)">
          <a
            href={data.waLink}
            target="_blank"
            rel="noopener noreferrer"
            className="flex-1 h-11 flex items-center justify-center gap-1.5 rounded-(--radius-sm) border-bold border-line-strong text-brand text-[13px] font-bold hover:bg-brand-soft transition-colors"
          >
            <MessageCircle size={16} /> تواصل واتساب
          </a>
          <button
            onClick={() => setBadgeModalOpen(true)}
            className="flex-1 h-11 flex items-center justify-center gap-1.5 rounded-(--radius-sm) border-bold border-line-strong text-accent text-[13px] font-bold hover:bg-accent-soft transition-colors"
          >
            <Award size={16} /> منح وسام
          </button>
          <button
            onClick={() => setNoteModalOpen(true)}
            className="flex-1 h-11 flex items-center justify-center gap-1.5 rounded-(--radius-sm) border-bold border-line-strong text-info text-[13px] font-bold hover:bg-info-soft transition-colors relative"
          >
            <Send size={16} /> ملاحظة
            {data.hasUnreadNote && <span className="absolute -top-1 -left-1 h-2.5 w-2.5 rounded-full bg-danger" />}
          </button>
        </div>
      </Card>


      {badgeModalOpen && (
        <QuickBadgeModal
          studentId={studentId}
          onClose={() => setBadgeModalOpen(false)}
          onGranted={(name) => {
            flash(`تم منح وسام "${name}"`);
            setBadgeModalOpen(false);
          }}
        />
      )}
      {noteModalOpen && (
        <QuickNoteModal
          studentId={studentId}
          onClose={() => setNoteModalOpen(false)}
          onSent={() => {
            flash("تم إرسال الملاحظة");
            setNoteModalOpen(false);
          }}
        />
      )}
      {pointsModalOpen && (
        <QuickPointsModal
          onClose={() => setPointsModalOpen(false)}
          onSubmit={(amount, reason) => {
            addPoints(amount, reason || undefined);
            setPointsModalOpen(false);
          }}
        />
      )}

      <Card className="mb-(--space-4)">
        <p className="text-[13px] font-bold text-ink mb-(--space-3)">حضور اليوم</p>
        {!data.programDayId ? (
          <CardDescription>اليوم ليس يوم برنامج في الموسم الحالي.</CardDescription>
        ) : (
          <div className="grid grid-cols-2 gap-(--space-2)">
            {ATTENDANCE_OPTIONS.map((opt) => {
              const Icon = opt.icon;
              const active = data.todayStatus === opt.value;
              return (
                <button
                  key={opt.value}
                  
                  onClick={() => markAttendance(opt.value)}
                  className={`min-h-[56px] rounded-(--radius-sm) border-bold flex items-center justify-center gap-2 font-bold text-sm transition-all ${
                    active
                      ? "border-line-strong shadow-brutal-sm"
                      : "bg-surface-raised text-ink border-line-strong hover:bg-surface-sunken"
                  }`}
                  style={
                    active
                      ? {
                          backgroundColor: `var(--color-${opt.tone})`,
                          color: `var(--color-on-${opt.tone})`,
                        }
                      : undefined
                  }
                >
                  <Icon size={18} /> {opt.label}
                </button>
              );
            })}
          </div>
        )}
      </Card>

      {data.seasonId && (
        <Card>
          <p className="text-[13px] font-bold text-ink mb-(--space-3)">إضافة نقاط</p>
          <div className="grid grid-cols-4 gap-(--space-2) mb-(--space-2)">
            {POINT_AMOUNTS.slice(0, 4).map((amt) => (
              <button
                key={`add-${amt}`}
                
                onClick={() => addPoints(amt)}
                className="min-h-[52px] rounded-(--radius-sm) border-bold border-line-strong bg-brand-soft text-brand-hover font-bold text-base flex items-center justify-center gap-1 hover:bg-brand hover:text-on-brand transition-colors"
              >
                <Plus size={14} /> {amt}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-4 gap-(--space-2)">
            {POINT_AMOUNTS.slice(0, 4).map((amt) => (
              <button
                key={`sub-${amt}`}
                
                onClick={() => addPoints(-amt)}
                className="min-h-[52px] rounded-(--radius-sm) border-bold border-line-strong bg-danger-soft text-danger font-bold text-base flex items-center justify-center gap-1 hover:bg-danger hover:text-on-danger transition-colors"
              >
                <Minus size={14} /> {amt}
              </button>
            ))}
          </div>
          <button
            onClick={() => setPointsModalOpen(true)}
            className="mt-(--space-2) w-full min-h-[44px] rounded-(--radius-sm) border-bold border-line-strong bg-surface-raised text-ink font-bold text-sm hover:bg-surface-sunken transition-colors"
          >
            نقاط مخصصة وسبب...
          </button>
        </Card>
      )}
    </main>
  );
}

function QuickPointsModal({
  onClose,
  onSubmit,
}: {
  onClose: () => void;
  onSubmit: (amount: number, reason: string) => void;
}) {
  const [amountText, setAmountText] = useState("");
  const [deduct, setDeduct] = useState(false);
  const [reason, setReason] = useState("");

  // لوحة أرقام الجوال لا تحوي إشارة السالب دائماً، لذلك الإضافة/الخصم زر منفصل
  const magnitude = Number(amountText.replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))));
  const isValid = Number.isInteger(magnitude) && magnitude > 0 && magnitude <= 1000;
  const amount = deduct ? -magnitude : magnitude;
  const presets = deduct ? POINT_REASONS_MINUS : POINT_REASONS_PLUS;

  return (
    <Modal title="نقاط مخصصة" onClose={onClose}>
      <div className="space-y-(--space-4)">
        <div className="grid grid-cols-[auto_1fr] gap-(--space-2)">
          <div className="grid grid-cols-2 rounded-(--radius-sm) border-bold border-line-strong overflow-hidden">
            {[false, true].map((d) => (
              <button
                key={String(d)}
                type="button"
                onClick={() => setDeduct(d)}
                aria-pressed={deduct === d}
                className={`h-11 px-(--space-4) text-sm font-bold ${
                  deduct === d ? (d ? "bg-danger text-on-danger" : "bg-brand text-on-brand") : "bg-surface-raised text-ink-muted"
                }`}
              >
                {d ? "خصم" : "إضافة"}
              </button>
            ))}
          </div>
          <Input
            inputMode="numeric"
            pattern="[0-9]*"
            value={amountText}
            onChange={(e) => setAmountText(e.target.value)}
            placeholder="عدد النقاط"
            aria-label="عدد النقاط"
            className="text-base"
            autoFocus
          />
        </div>
        <div>
          <p className="text-[13px] font-bold text-ink mb-(--space-2)">السبب (يظهر لولي الأمر)</p>
          <div className="flex flex-wrap gap-1.5 mb-(--space-2)">
            {presets.map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setReason(reason === r ? "" : r)}
                aria-pressed={reason === r}
                className={`h-8 px-3 rounded-full text-[13px] font-semibold ${
                  reason === r ? "bg-ink text-surface" : "border border-line bg-surface-raised text-ink-muted"
                }`}
              >
                {r}
              </button>
            ))}
          </div>
          <Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="أو اكتب سبباً آخر" className="text-base" />
        </div>
        <div className="flex justify-end gap-(--space-2)">
          <Button type="button" variant="ghost" onClick={onClose}>
            إلغاء
          </Button>
          <Button type="button" variant={deduct ? "danger" : "primary"} disabled={!isValid} onClick={() => onSubmit(amount, reason.trim())}>
            {isValid ? `${deduct ? "خصم" : "إضافة"} ${magnitude}` : "حفظ"}
          </Button>
        </div>
      </div>
    </Modal>
  );
}

function QuickBadgeModal({
  studentId,
  onClose,
  onGranted,
}: {
  studentId: string;
  onClose: () => void;
  onGranted: (badgeName: string) => void;
}) {
  const [badges, setBadges] = useState<QuickBadgeOption[] | null>(null);
  const [pendingId, setPendingId] = useState<string | null>(null);

  useEffect(() => {
    getActiveBadgesAction().then(setBadges);
  }, []);

  const grant = async (b: QuickBadgeOption) => {
    setPendingId(b.id);
    const result = await quickGrantBadgeAction(studentId, b.id);
    setPendingId(null);
    if (!result?.error) onGranted(b.name);
  };

  return (
    <Modal title="منح وسام" onClose={onClose}>
      {badges === null ? (
        <p className="text-sm text-ink-muted text-center py-(--space-6)">جارِ التحميل...</p>
      ) : badges.length === 0 ? (
        <CardDescription>لا توجد أوسمة فعّالة بعد.</CardDescription>
      ) : (
        <div className="grid grid-cols-2 gap-(--space-2)">
          {badges.map((b) => (
            <button
              key={b.id}
              onClick={() => grant(b)}
              disabled={pendingId === b.id}
              className="flex items-center gap-(--space-2) rounded-(--radius-sm) border-bold border-line-strong px-(--space-3) py-(--space-3) hover:bg-accent-soft transition-colors text-right"
            >
              <span className="text-2xl">{b.icon || "🏅"}</span>
              <span className="text-sm font-bold text-ink">{b.name}</span>
            </button>
          ))}
        </div>
      )}
    </Modal>
  );
}

function QuickNoteModal({ studentId, onClose, onSent }: { studentId: string; onClose: () => void; onSent: () => void }) {
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState(false);

  const send = async () => {
    if (!message.trim()) return;
    setPending(true);
    const result = await quickSendNoteAction(studentId, message);
    setPending(false);
    if (!result?.error) onSent();
  };

  return (
    <Modal title="إرسال ملاحظة لولي الأمر" onClose={onClose}>
      <div className="space-y-(--space-4)">
        <Textarea value={message} onChange={(e) => setMessage(e.target.value)} rows={4} placeholder="اكتب ملاحظتك هنا..." autoFocus />
        <div className="flex justify-end gap-(--space-2)">
          <Button type="button" variant="ghost" onClick={onClose}>
            إلغاء
          </Button>
          <Button type="button" disabled={!message.trim() || pending} onClick={send}>
            <Send size={14} /> {pending ? "جارِ الإرسال..." : "إرسال"}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
