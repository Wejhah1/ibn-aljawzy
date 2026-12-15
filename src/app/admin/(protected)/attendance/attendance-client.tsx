"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter, usePathname } from "next/navigation";
import { toast } from "sonner";
import { Card, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import {
  setAttendanceAction,
  clearAttendanceAction,
  bulkMarkPresentAction,
  bulkSendWhatsappAction,
  getStudentAttendanceHistoryAction,
  getAutoPointsSettingsAction,
  getAttendancePrintCirclesAction,
  type AttendancePrintCircle,
  saveAutoPointsSettingsAction,
  type AttendanceHistoryEntry,
  type AutoPointsSettings,
} from "./actions";
import { fillTemplate, buildWaMeLink, type WhatsappVariables } from "@/lib/whatsapp";
import { createClient } from "@/lib/supabase/client";
import type { ProgramInfo } from "@/lib/settings";
import { Input, Label } from "@/components/ui/input";
import {
  CheckCircle2,
  XCircle,
  Clock,
  FileWarning,
  Circle,
  MessageCircle,
  ListChecks,
  Send,
  Loader2,
  History,
  Search,
  Trophy,
  Settings2,
  Info,
  Printer,
  Download,
  X,
  ChevronRight,
  ChevronLeft,
  CalendarDays,
  RotateCcw,
  Eraser,
} from "lucide-react";
import { GroupTag, SessionTag } from "@/components/ui/tags";
import { FilterSelect } from "@/components/ui/filter-select";
import { hijriDate, hijriWeekday } from "@/lib/date";
import { LottieLoader } from "@/components/ui/lottie-loader";

type Status = "present" | "absent" | "late" | "excused" | null;

interface Row {
  studentId: string;
  code: string;
  fullName: string;
  guardianPhone: string;
  circleId: string | null;
  groupId: string | null;
  circleName: string | null;
  groupName: string | null;
  groupColor: string | null;
  status: Status;
}

const STATUS_META: Record<Exclude<Status, null>, { label: string; icon: typeof CheckCircle2; tone: string }> = {
  present: { label: "حاضر", icon: CheckCircle2, tone: "success" },
  late: { label: "متأخر", icon: Clock, tone: "warning" },
  excused: { label: "بعذر", icon: FileWarning, tone: "info" },
  absent: { label: "غائب", icon: XCircle, tone: "danger" },
};

export function AttendanceClient({
  seasonName,
  seasonId,
  programDays,
  selectedDay,
  todayIso,
  openSummary = false,
  circles,
  groups,
  selectedCircle,
  selectedGroup,
  rows: initialRows,
  programInfo,
  absentTemplate,
  lateTemplate,
}: {
  seasonName: string;
  seasonId: string;
  programDays: { id: string; day_date: string; is_holiday: boolean; note: string | null }[];
  selectedDay: { id: string; day_date: string; is_holiday: boolean; note: string | null } | null;
  todayIso: string;
  openSummary?: boolean;
  circles: { id: string; name: string }[];
  groups: { id: string; name: string; color_token?: string | null }[];
  selectedCircle: string;
  selectedGroup: string;
  rows: Row[];
  programInfo: ProgramInfo;
  absentTemplate: string;
  lateTemplate: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [circleFilter, setCircleFilter] = useState(selectedCircle);
  const [groupFilter, setGroupFilter] = useState(selectedGroup);
  const buildUrl = (day: string, circle: string, group: string) => {
    const params = new URLSearchParams();
    if (day) params.set("day", day);
    if (circle) params.set("circle", circle);
    if (group) params.set("group", group);
    const qs = params.toString();
    return qs ? `${pathname}?${qs}` : pathname;
  };
  // الحلقة والمجموعة: تصفية فورية محلياً (كل الطلاب محمّلون مسبقاً) مع تحديث الرابط بدون طلب للسيرفر
  const applyLocalFilter = (circle: string, group: string) => {
    setCircleFilter(circle);
    setGroupFilter(group);
    window.history.replaceState(null, "", buildUrl(selectedDay?.id ?? "", circle, group));
  };
  // اليوم: يُجلب من السيرفر (حالة الحضور تتغير) مع مؤشر تحميل
  const [dayPending, startDayTransition] = useTransition();
  const changeDay = (dayId: string) => {
    startDayTransition(() => {
      router.replace(buildUrl(dayId, circleFilter, groupFilter));
    });
  };
  const [allRows, setRows] = useState(initialRows);
  const rows = useMemo(
    () => allRows.filter((r) => (!circleFilter || r.circleId === circleFilter) && (!groupFilter || r.groupId === groupFilter)),
    [allRows, circleFilter, groupFilter]
  );

  // ===== محرّك الحفظ =====
  // الجوال في الميدان قد يفقد الشبكة لحظياً، والمشرف قد يضغط بسرعة ويغيّر رأيه. لذلك:
  // - طلب واحد فقط لكل طالب في نفس الوقت، وآخر ضغطة هي التي تُحفظ (لا تصل الطلبات بترتيب خاطئ).
  // - أي فشل يبقى ظاهراً على البطاقة ويُعاد تلقائياً عند عودة الشبكة، ولا يُبتلع بصمت.
  type Op = { dayId: string; status: Status };
  const inflight = useRef(new Set<string>());
  const queued = useRef(new Map<string, Op>());
  // الحالة المحلية التي لم يؤكدها الخادم بعد (مفتاحها اليوم + الطالب) — تحميها من الكتابة فوقها عند التحديث
  const unconfirmed = useRef(new Map<string, Status>());
  const [saving, setSaving] = useState<Set<string>>(new Set());
  const [failed, setFailed] = useState<Map<string, Op>>(new Map());
  const lastLocalChange = useRef<Map<string, number>>(new Map());
  const lastErrorToast = useRef(0);

  const setIn = (setter: typeof setSaving, id: string, on: boolean) =>
    setter((prev) => {
      if (prev.has(id) === on) return prev;
      const next = new Set(prev);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });

  // يرسل طلبات الطالب واحداً تلو الآخر حتى تفرغ قائمته؛ آخر حالة مطلوبة هي ما يبقى في الخادم.
  const flush = useCallback(async (studentId: string) => {
    if (inflight.current.has(studentId) || !queued.current.has(studentId)) return;
    inflight.current.add(studentId);
    setIn(setSaving, studentId, true);
    let op = queued.current.get(studentId)!;
    let ok = true;
    while (queued.current.has(studentId)) {
      op = queued.current.get(studentId)!;
      queued.current.delete(studentId);
      const request = op.status
        ? setAttendanceAction(studentId, op.dayId, op.status)
        : clearAttendanceAction([studentId], op.dayId);
      ok = await request.then((res) => !res.error).catch(() => false);
    }
    inflight.current.delete(studentId);
    lastLocalChange.current.set(studentId, Date.now());
    if (ok) unconfirmed.current.delete(`${op.dayId}:${studentId}`);
    const failedOp = op;
    setFailed((prev) => {
      if (ok) {
        if (!prev.has(studentId)) return prev;
        const next = new Map(prev);
        next.delete(studentId);
        return next;
      }
      return new Map(prev).set(studentId, failedOp);
    });
    if (!ok && Date.now() - lastErrorToast.current > 4000) {
      lastErrorToast.current = Date.now();
      toast.error("تعذّر الحفظ — تحقق من الشبكة، سنعيد المحاولة تلقائياً");
    }
    setIn(setSaving, studentId, false);
  }, []);

  const save = useCallback(
    (studentId: string, dayId: string, status: Status) => {
      lastLocalChange.current.set(studentId, Date.now());
      unconfirmed.current.set(`${dayId}:${studentId}`, status);
      queued.current.set(studentId, { dayId, status });
      flush(studentId);
    },
    [flush]
  );

  const retryFailed = useCallback(() => {
    failed.forEach((op, studentId) => {
      if (!queued.current.has(studentId)) queued.current.set(studentId, op);
      flush(studentId);
    });
  }, [failed, flush]);

  // إعادة المحاولة تلقائياً عند عودة الشبكة، وكل ١٠ ثوانٍ ما دام هناك فشل
  useEffect(() => {
    if (failed.size === 0) return;
    window.addEventListener("online", retryFailed);
    const t = setInterval(() => navigator.onLine && retryFailed(), 10000);
    return () => {
      window.removeEventListener("online", retryFailed);
      clearInterval(t);
    };
  }, [failed, retryFailed]);

  // تنبيه قبل مغادرة الصفحة إن بقي شيء لم يُحفظ
  const unsavedCount = new Set([...saving, ...failed.keys()]).size;
  useEffect(() => {
    if (unsavedCount === 0) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [unsavedCount]);

  // بيانات جديدة من الخادم (تغيير اليوم أو تحديث): نأخذها، إلا ما لم يؤكَّد حفظه محلياً بعد
  useEffect(() => {
    const dayId = selectedDay?.id ?? "";
    setRows(
      initialRows.map((r) => {
        const key = `${dayId}:${r.studentId}`;
        return unconfirmed.current.has(key) ? { ...r, status: unconfirmed.current.get(key) ?? null } : r;
      })
    );
  }, [initialRows, selectedDay?.id]);

  const [summaryOpen, setSummaryOpen] = useState(openSummary);
  const [pointsSettingsOpen, setPointsSettingsOpen] = useState(false);
  const [studentSheet, setStudentSheet] = useState<Row | null>(null);
  const [historyFor, setHistoryFor] = useState<Row | null>(null);
  const [nameQuery, setNameQuery] = useState("");
  // تصفية حسب الحالة عند الضغط على أحد ألوان الشريط (مثل «لم يُسجَّل» فقط)
  const [statusFilter, setStatusFilter] = useState<Exclude<Status, null> | "unmarked" | null>(null);
  // من سُجّل أثناء تفعيل تصفية يبقى ظاهراً في مكانه حتى تتغير التصفية: لو اختفى فوراً لانزلقت
  // البطاقة التالية تحت إصبع المشرف وسُجّلت له ضغطة لم يقصدها.
  const [keepVisible, setKeepVisible] = useState<Set<string>>(new Set());
  const changeStatusFilter = (value: typeof statusFilter) => {
    setStatusFilter(value);
    setKeepVisible(new Set());
  };

  const stats = useMemo(() => {
    const s = { present: 0, absent: 0, late: 0, excused: 0, unmarked: 0 };
    for (const r of rows) {
      if (r.status) s[r.status]++;
      else s.unmarked++;
    }
    return s;
  }, [rows]);

  const filteredRows = useMemo(() => {
    const q = nameQuery.trim();
    return rows.filter(
      (r) =>
        (!q || r.fullName.includes(q) || r.code.includes(q)) &&
        (!statusFilter ||
          keepVisible.has(r.studentId) ||
          (statusFilter === "unmarked" ? !r.status : r.status === statusFilter))
    );
  }, [rows, nameQuery, statusFilter, keepVisible]);

  // التنقل بين الأيام بالأسهم يتخطى العطل؛ والضغط على التاريخ يفتح منتقي التاريخ لأي يوم بعيد
  const workDays = useMemo(() => programDays.filter((d) => !d.is_holiday), [programDays]);
  const prevDay = selectedDay ? [...workDays].reverse().find((d) => d.day_date < selectedDay.day_date) : undefined;
  const nextDay = selectedDay ? workDays.find((d) => d.day_date > selectedDay.day_date) : undefined;
  const pickDate = (iso: string) => {
    if (!iso) return;
    const exact = programDays.find((d) => d.day_date === iso);
    if (exact) return changeDay(exact.id);
    const target = new Date(iso).getTime();
    const nearest = [...workDays].sort(
      (a, b) => Math.abs(new Date(a.day_date).getTime() - target) - Math.abs(new Date(b.day_date).getTime() - target)
    )[0];
    if (nearest) changeDay(nearest.id);
  };

  const setStatus = (studentId: string, status: Status) => {
    if (!selectedDay || selectedDay.is_holiday) return;
    const current = allRows.find((r) => r.studentId === studentId)?.status ?? null;
    if (current === status) return;
    navigator.vibrate?.(8);
    if (statusFilter) setKeepVisible((prev) => new Set(prev).add(studentId));
    setRows((prev) => prev.map((r) => (r.studentId === studentId ? { ...r, status } : r)));
    save(studentId, selectedDay.id, status);
  };

  const [bulkPending, startBulk] = useTransition();
  const markAllPresent = () => {
    if (!selectedDay || selectedDay.is_holiday) return;
    const dayId = selectedDay.id;
    const unmarkedIds = rows.filter((r) => !r.status).map((r) => r.studentId);
    if (unmarkedIds.length === 0) return;
    navigator.vibrate?.(15);
    const idSet = new Set(unmarkedIds);
    for (const id of unmarkedIds) {
      lastLocalChange.current.set(id, Date.now());
      unconfirmed.current.set(`${dayId}:${id}`, "present");
    }
    setRows((prev) => prev.map((r) => (idSet.has(r.studentId) ? { ...r, status: "present" } : r)));
    startBulk(async () => {
      const res = await bulkMarkPresentAction(unmarkedIds, dayId).catch(() => ({ failed: unmarkedIds }));
      const failedIds = new Set(res.failed);
      for (const id of unmarkedIds) if (!failedIds.has(id)) unconfirmed.current.delete(`${dayId}:${id}`);
      if (failedIds.size > 0) {
        setFailed((prev) => {
          const next = new Map(prev);
          failedIds.forEach((id) => next.set(id, { dayId, status: "present" }));
          return next;
        });
        toast.error(`تعذّر حفظ ${failedIds.size} طالب — سنعيد المحاولة تلقائياً`);
        return;
      }
      toast.success(`سُجّل ${unmarkedIds.length} طالب حاضرين`, {
        action: {
          label: "تراجع",
          onClick: () => {
            setRows((prev) => prev.map((r) => (idSet.has(r.studentId) ? { ...r, status: null } : r)));
            for (const id of unmarkedIds) save(id, dayId, null);
          },
        },
      });
    });
  };

  // مزامنة فورية بين الأجهزة: أي تعليم حضور يسجّله مشرف آخر على نفس اليوم يظهر هنا مباشرة
  // بدون تحديث الصفحة، عبر Supabase Realtime على جدول attendance_records.
  useEffect(() => {
    if (!selectedDay) return;
    const supabase = createClient();
    let cancelled = false;
    let channel: ReturnType<typeof supabase.channel> | null = null;
    let refreshTimer: ReturnType<typeof setTimeout> | undefined;

    (async () => {
      // يجب تمرير جلسة المستخدم إلى عميل Realtime صراحةً قبل الاشتراك، وإلا فسيتم تقييم
      // سياسات RLS كزائر مجهول (anon) وترفض بث تغييرات attendance_records.
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (cancelled) return;
      if (session) supabase.realtime.setAuth(session.access_token);

      channel = supabase
        // اسم فريد لكل تشغيل لهذا الـ effect: تفادي تعارض React StrictMode الذي يعيد
        // استخدام قناة سابقة لم يكتمل إلغاء اشتراكها بعد ويرفض إضافة مستمع جديد إليها.
        .channel(`attendance-day-${selectedDay.id}-${crypto.randomUUID()}`)
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "attendance_records", filter: `program_day_id=eq.${selectedDay.id}` },
          (payload) => {
            if (payload.eventType === "DELETE") {
              // سجل الحذف لا يحمل student_id دائماً؛ نعيد جلب اليوم بهدوء (مرة واحدة لأي دفعة حذف)
              clearTimeout(refreshTimer);
              refreshTimer = setTimeout(() => router.refresh(), 1500);
              return;
            }
            const record = payload.new as { student_id?: string; status?: Status } | null;
            if (!record?.student_id) return;
            // تجاهل الصدى القادم من تعديلنا المحلي نفسه خلال آخر 4 ثوانٍ لتفادي أي وميض
            const justChangedLocally = Date.now() - (lastLocalChange.current.get(record.student_id) ?? 0) < 4000;
            if (justChangedLocally || inflight.current.has(record.student_id)) return;
            setRows((prev) =>
              prev.map((r) => (r.studentId === record.student_id ? { ...r, status: record.status ?? r.status } : r))
            );
          }
        )
        .subscribe((status) => {
          if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
            console.error("[attendance realtime] فشل الاشتراك:", status);
          }
        });
    })();

    return () => {
      cancelled = true;
      clearTimeout(refreshTimer);
      if (channel) supabase.removeChannel(channel);
    };
  }, [selectedDay, router]);

  // الجوال ينام ويفقد اتصال Realtime: عند العودة للصفحة بعد غياب نجلب آخر حالة لليوم
  useEffect(() => {
    let hiddenAt = 0;
    const onVisibility = () => {
      if (document.visibilityState === "hidden") hiddenAt = Date.now();
      else if (hiddenAt && Date.now() - hiddenAt > 20000) router.refresh();
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [router]);

  const dayLabel = selectedDay ? hijriWeekday(selectedDay.day_date) : "—";
  const isHoliday = !selectedDay || selectedDay.is_holiday;
  const marked = rows.length - stats.unmarked;

  return (
    <main className="p-(--space-4) md:p-(--space-8) max-w-[1100px] mx-auto pb-[190px] md:pb-24">
      <div className="hidden md:flex items-center justify-between flex-wrap gap-(--space-3) mb-(--space-6)">
        <div>
          <h1 className="text-[22px] leading-[30px] font-bold text-ink">كشف الحضور</h1>
          <p className="text-sm text-ink-muted mt-1">{seasonName}</p>
        </div>
        <div className="flex items-center gap-(--space-2)">
          <Button variant="outline" onClick={() => setPointsSettingsOpen(true)}>
            <Settings2 size={16} /> النقاط التلقائية
          </Button>
          <Button variant="secondary" onClick={markAllPresent} disabled={isHoliday || stats.unmarked === 0 || bulkPending}>
            الباقون حاضر ({stats.unmarked})
          </Button>
          <Button onClick={() => setSummaryOpen(true)}>
            <ListChecks size={16} /> إنهاء اليوم
          </Button>
        </div>
      </div>

      {/* اختيار اليوم والحلقة والمجموعة */}
      <div className="grid gap-(--space-3) md:grid-cols-[minmax(280px,340px)_1fr_1fr] mb-(--space-4)">
        <div className="grid grid-cols-[44px_1fr_44px] gap-(--space-2)">
          <button
            type="button"
            onClick={() => prevDay && changeDay(prevDay.id)}
            disabled={!prevDay || dayPending}
            aria-label="اليوم السابق"
            className="flex h-11 items-center justify-center rounded-(--radius-sm) border border-line bg-surface-raised text-ink-muted hover:bg-surface-sunken disabled:opacity-(--opacity-disabled)"
          >
            <ChevronRight size={18} />
          </button>
          <label className="relative flex h-11 items-center justify-center gap-(--space-2) rounded-(--radius-sm) border-bold border-line-strong bg-surface-raised text-sm font-semibold text-ink cursor-pointer">
            {dayPending ? <Loader2 size={16} className="animate-spin text-ink-muted" /> : <CalendarDays size={16} className="text-ink-muted" />}
            <span className="truncate">{dayLabel}</span>
            {selectedDay?.day_date === todayIso && <Badge tone="success">اليوم</Badge>}
            {selectedDay?.is_holiday && <Badge tone="danger">عطلة</Badge>}
            <input
              type="date"
              aria-label="اختر التاريخ"
              value={selectedDay?.day_date ?? ""}
              min={programDays[0]?.day_date}
              max={programDays[programDays.length - 1]?.day_date}
              onChange={(e) => pickDate(e.target.value)}
              className="absolute inset-0 opacity-0 cursor-pointer w-full"
            />
          </label>
          <button
            type="button"
            onClick={() => nextDay && changeDay(nextDay.id)}
            disabled={!nextDay || dayPending}
            aria-label="اليوم التالي"
            className="flex h-11 items-center justify-center rounded-(--radius-sm) border border-line bg-surface-raised text-ink-muted hover:bg-surface-sunken disabled:opacity-(--opacity-disabled)"
          >
            <ChevronLeft size={18} />
          </button>
        </div>
        <div className="grid grid-cols-2 gap-(--space-2) md:contents">
          <FilterSelect label="الحلقة" value={circleFilter} onChange={(v) => applyLocalFilter(v, groupFilter)} allLabel="كل الحلقات" options={circles} />
          <FilterSelect label="المجموعة" value={groupFilter} onChange={(v) => applyLocalFilter(circleFilter, v)} allLabel="كل المجموعات" options={groups} />
        </div>
      </div>

      {/* شريط ملوّن يلخص حالة اليوم، والضغط على أي حالة يعرض طلابها فقط */}
      <Card className="mb-(--space-4) flex flex-col items-center gap-(--space-3) text-center md:flex-row md:text-right">
        <p className="text-sm font-semibold text-ink whitespace-nowrap">
          {marked} من {rows.length} مسجّلون
        </p>
        <div className="flex h-3 w-full md:flex-1 overflow-hidden rounded-full border border-line bg-neutral-soft">
          {(["present", "late", "excused", "absent"] as const).map((key) =>
            stats[key] > 0 ? (
              <span
                key={key}
                style={{ width: `${(stats[key] / Math.max(rows.length, 1)) * 100}%`, backgroundColor: `var(--color-${STATUS_META[key].tone})` }}
              />
            ) : null
          )}
        </div>
        <div className="flex flex-wrap items-center justify-center gap-x-(--space-2) gap-y-1">
          {([...(Object.keys(STATUS_META) as Exclude<Status, null>[]), "unmarked"] as const).map((key) => {
            const count = key === "unmarked" ? stats.unmarked : stats[key];
            const label = key === "unmarked" ? "لم يُسجَّل" : STATUS_META[key].label;
            const color = key === "unmarked" ? "var(--color-ink-faint)" : `var(--color-${STATUS_META[key].tone})`;
            const active = statusFilter === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => changeStatusFilter(active ? null : key)}
                aria-pressed={active}
                className={`inline-flex items-center gap-1.5 h-8 px-(--space-2) rounded-full text-[12px] font-semibold transition-colors ${
                  active ? "bg-ink text-surface" : "text-ink-muted hover:bg-surface-sunken"
                }`}
              >
                <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: color }} />
                {label}
                <span className={active ? "font-bold" : "font-bold text-ink"}>{count}</span>
              </button>
            );
          })}
        </div>
        {failed.size > 0 && (
          <button
            type="button"
            onClick={retryFailed}
            className="flex w-full items-center justify-center gap-1.5 h-9 rounded-(--radius-sm) bg-danger-soft text-danger text-[13px] font-bold"
          >
            <RotateCcw size={14} /> لم يُحفظ {failed.size} — اضغط لإعادة المحاولة
          </button>
        )}
      </Card>

      <div className="relative mb-(--space-4)">
        <Search size={16} className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-faint" />
        <input
          type="search"
          value={nameQuery}
          onChange={(e) => setNameQuery(e.target.value)}
          placeholder="ابحث باسم الطالب أو رقمه"
          enterKeyHint="search"
          className="w-full h-11 rounded-(--radius-sm) border border-line bg-surface-raised pr-9 pl-3 text-base md:text-sm text-ink placeholder:text-ink-faint"
        />
      </div>

      {statusFilter && (
        <div className="flex items-center justify-center gap-(--space-2) mb-(--space-4) text-[13px] text-ink-muted">
          يُعرض {filteredRows.length} طالب فقط
          <button type="button" onClick={() => changeStatusFilter(null)} className="font-semibold text-brand">
            عرض الكل
          </button>
        </div>
      )}

      {(nameQuery.trim() || statusFilter) && filteredRows.length === 0 && (
        <Card className="mb-(--space-4)">
          <CardDescription className="text-center">
            {statusFilter === "unmarked" && !nameQuery.trim() ? "سُجّل الجميع ✓" : "لا يوجد طالب مطابق."}
          </CardDescription>
        </Card>
      )}

      {!selectedDay && (
        <Card className="mb-(--space-4) border-warning bg-warning-soft">
          <CardDescription className="text-warning font-semibold">لا توجد أيام برنامج لهذا الموسم بعد.</CardDescription>
        </Card>
      )}

      {selectedDay?.is_holiday && (
        <Card className="mb-(--space-4) border-danger bg-danger-soft">
          <CardDescription className="text-danger font-semibold">
            هذا اليوم عطلة{selectedDay.note ? `، ${selectedDay.note}` : ""}. لا يمكن تسجيل حضور فيه.
          </CardDescription>
        </Card>
      )}

      {/* جدول للشاشات الكبيرة */}
      <div className={`hidden md:block rounded-(--radius-md) border border-line overflow-hidden transition-opacity ${dayPending ? "opacity-50 pointer-events-none" : ""}`}>
        <table className="w-full text-sm">
          <thead className="bg-surface-sunken">
            <tr>
              <th className="p-(--space-3) text-right font-semibold text-ink-muted">الطالب</th>
              <th className="p-(--space-3) text-right font-semibold text-ink-muted">الحلقة</th>
              <th className="p-(--space-3) text-center font-semibold text-ink-muted">الحالة</th>
            </tr>
          </thead>
          <tbody>
            {filteredRows.map((r) => (
              <tr key={r.studentId} className="border-t border-line bg-surface-raised">
                <td className="p-(--space-3)">
                  <button type="button" onClick={() => setStudentSheet(r)} className="font-semibold text-ink hover:text-brand text-right">
                    {r.fullName}
                  </button>{" "}
                  <span className="font-mono text-[12px] text-ink-muted">#{r.code}</span>
                  <SaveDot saving={saving.has(r.studentId)} failed={failed.has(r.studentId)} />
                </td>
                <td className="p-(--space-3) text-ink-muted">
                  {r.circleName ?? "—"} {r.groupName ? `· ${r.groupName}` : ""}
                </td>
                <td className="p-(--space-2)">
                  <div className="flex items-center justify-center gap-(--space-2)">
                    {(Object.keys(STATUS_META) as Exclude<Status, null>[]).map((key) => {
                      const meta = STATUS_META[key];
                      const Icon = meta.icon;
                      const active = r.status === key;
                      return (
                        <button
                          key={key}
                          disabled={isHoliday}
                          onClick={() => setStatus(r.studentId, key)}
                          title={meta.label}
                          aria-label={meta.label}
                          aria-pressed={active}
                          className="h-10 w-10 rounded-(--radius-sm) border-bold flex items-center justify-center transition-colors"
                          style={
                            active
                              ? {
                                  backgroundColor: `var(--color-${meta.tone})`,
                                  color: `var(--color-on-${meta.tone})`,
                                  borderColor: "var(--color-line-strong)",
                                }
                              : { borderColor: "var(--color-line)", color: "var(--color-ink-faint)" }
                          }
                        >
                          <Icon size={17} />
                        </button>
                      );
                    })}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* بطاقات الجوال: الاسم ثم أزرار الحالة الأربعة فقط. الضغط على الاسم يفتح خيارات الطالب. */}
      <div className={`md:hidden space-y-(--space-3) ${dayPending ? "opacity-50 pointer-events-none" : ""}`}>
        {filteredRows.map((r) => (
          <div key={r.studentId} className="rounded-(--radius-md) border border-line bg-surface-raised p-(--space-4) flex flex-col gap-(--space-3)">
            <button type="button" onClick={() => setStudentSheet(r)} className="flex flex-col items-center gap-1.5 text-center w-full">
              {/* الاسم كاملاً دائماً: يلتف لسطر ثانٍ إن طال ولا يُختصر */}
              <span className="font-semibold text-ink text-[15px] leading-[22px] break-words max-w-full">
                {r.fullName}
                <SaveDot saving={saving.has(r.studentId)} failed={failed.has(r.studentId)} />
              </span>
              {(r.groupName || r.circleName) && (
                <span className="flex flex-wrap items-center justify-center gap-1.5 max-w-full">
                  {r.groupName && <GroupTag name={r.groupName} token={r.groupColor} />}
                  {r.circleName && <SessionTag name={r.circleName} />}
                </span>
              )}
            </button>
            <div className="grid grid-cols-4 gap-(--space-2)">
              {(Object.keys(STATUS_META) as Exclude<Status, null>[]).map((key) => {
                const meta = STATUS_META[key];
                const Icon = meta.icon;
                const active = r.status === key;
                return (
                  <button
                    key={key}
                    disabled={isHoliday}
                    onClick={() => setStatus(r.studentId, key)}
                    aria-pressed={active}
                    className={`min-h-[48px] rounded-(--radius-xs) flex flex-col items-center justify-center gap-0.5 text-[12px] font-semibold transition-colors disabled:opacity-(--opacity-disabled) ${
                      active ? "border-bold border-line-strong shadow-brutal-sm" : "border border-line bg-surface-raised text-ink-muted"
                    }`}
                    style={active ? { backgroundColor: `var(--color-${meta.tone})`, color: `var(--color-on-${meta.tone})` } : undefined}
                  >
                    <Icon size={16} />
                    {meta.label}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      {/* أزرار ثابتة أسفل شاشة الجوال فوق الشريط السفلي */}
      <div className="md:hidden print:hidden fixed inset-x-0 z-30 bottom-[calc(64px+env(safe-area-inset-bottom))] border-t border-line bg-surface-raised px-(--space-4) py-(--space-3) flex gap-(--space-3)">
        <Button variant="secondary" className="flex-1" onClick={markAllPresent} disabled={isHoliday || stats.unmarked === 0 || bulkPending}>
          {bulkPending ? <Loader2 size={16} className="animate-spin" /> : null} الباقون حاضر ({stats.unmarked})
        </Button>
        <Button className="flex-1" onClick={() => setSummaryOpen(true)}>
          <ListChecks size={16} /> إنهاء اليوم
        </Button>
      </div>

      {studentSheet && (
        <StudentSheet
          row={allRows.find((r) => r.studentId === studentSheet.studentId) ?? studentSheet}
          canClear={!isHoliday}
          onClose={() => setStudentSheet(null)}
          onHistory={() => {
            setHistoryFor(studentSheet);
            setStudentSheet(null);
          }}
          onClear={() => {
            setStatus(studentSheet.studentId, null);
            setStudentSheet(null);
          }}
        />
      )}

      {summaryOpen && (
        <EndDayModal
          rows={rows}
          seasonId={seasonId}
          dayId={selectedDay?.id ?? null}
          onClose={() => setSummaryOpen(false)}
          onOpenPoints={() => setPointsSettingsOpen(true)}
          programInfo={programInfo}
          absentTemplate={absentTemplate}
          lateTemplate={lateTemplate}
          dayLabel={dayLabel}
          dayDate={selectedDay?.day_date ?? todayIso}
        />
      )}

      {historyFor && (
        <AttendanceHistoryModal seasonId={seasonId} row={historyFor} onClose={() => setHistoryFor(null)} />
      )}

      {pointsSettingsOpen && <AutoPointsSettingsModal seasonId={seasonId} onClose={() => setPointsSettingsOpen(false)} />}
    </main>
  );
}

function AutoPointsSettingsModal({ seasonId, onClose }: { seasonId: string; onClose: () => void }) {
  const [settings, setSettings] = useState<AutoPointsSettings | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    getAutoPointsSettingsAction(seasonId).then(setSettings);
  }, [seasonId]);

  const save = async () => {
    if (!settings) return;
    setSaving(true);
    setSaved(false);
    const res = await saveAutoPointsSettingsAction(seasonId, settings).catch(() => ({ error: "network" }));
    setSaving(false);
    if (res.error) {
      toast.error("تعذّر حفظ الإعدادات");
      return;
    }
    setSaved(true);
    setTimeout(() => setSaved(false), 1800);
  };

  return (
    <Modal title="النقاط التلقائية للحضور" onClose={onClose} maxWidth="480px">
      {!settings ? (
        <div className="flex items-center justify-center py-(--space-8)">
          <LottieLoader size={72} />
        </div>
      ) : (
        <div className="space-y-(--space-4)">
          <label className="flex items-center justify-between rounded-(--radius-sm) border-bold border-line-strong px-(--space-4) py-(--space-3) cursor-pointer">
            <span className="text-sm font-bold text-ink">تفعيل منح النقاط تلقائياً عند تسجيل الحضور</span>
            <input
              type="checkbox"
              checked={settings.isEnabled}
              onChange={(e) => setSettings({ ...settings, isEnabled: e.target.checked })}
              className="h-6 w-6 accent-[var(--color-brand)]"
            />
          </label>

          <div
            className={`grid grid-cols-2 gap-(--space-3) transition-opacity ${
              settings.isEnabled ? "opacity-100" : "opacity-40 pointer-events-none"
            }`}
          >
            <div>
              <Label htmlFor="pts_present">حاضر</Label>
              <Input
                id="pts_present"
                type="number"
                value={settings.pointsPresent}
                onChange={(e) => setSettings({ ...settings, pointsPresent: Number(e.target.value) })}
              />
            </div>
            <div>
              <Label htmlFor="pts_late">متأخر</Label>
              <Input
                id="pts_late"
                type="number"
                value={settings.pointsLate}
                onChange={(e) => setSettings({ ...settings, pointsLate: Number(e.target.value) })}
              />
            </div>
            <div>
              <Label htmlFor="pts_excused">بعذر</Label>
              <Input
                id="pts_excused"
                type="number"
                value={settings.pointsExcused}
                onChange={(e) => setSettings({ ...settings, pointsExcused: Number(e.target.value) })}
              />
            </div>
            <div>
              <Label htmlFor="pts_absent">غائب</Label>
              <Input
                id="pts_absent"
                type="number"
                value={settings.pointsAbsent}
                onChange={(e) => setSettings({ ...settings, pointsAbsent: Number(e.target.value) })}
              />
            </div>
          </div>

          <div className="flex items-start gap-2 rounded-(--radius-sm) bg-info-soft px-(--space-3) py-(--space-3) text-[12px] text-ink-muted leading-relaxed">
            <Info size={14} className="text-info shrink-0 mt-0.5" />
            <p>
              يمكنك استخدام أرقام سالبة (مثل -5) للخصم عند الغياب. النظام آمن تماماً: تغيير حالة الطالب لأي وقت (مثلاً من
              حاضر إلى غائب) يستبدل نقاط الحضور التلقائية بالكامل بدل أن يضيف أو يطرح فوقها، فلا يمكن أن يتكرر أو يتراكم
              الاحتساب مهما بدّلت الحالة. تغيير القيم هنا يُطبَّق على أي تسجيل جديد أو تعديل لاحق فقط، ولا يُعيد حساب
              الأيام السابقة تلقائياً.
            </p>
          </div>

          <div className="flex justify-end gap-(--space-2)">
            <Button type="button" variant="ghost" onClick={onClose}>
              إغلاق
            </Button>
            <Button type="button" onClick={save} disabled={saving}>
              <Trophy size={14} /> {saving ? "جارِ الحفظ..." : saved ? "تم الحفظ ✓" : "حفظ"}
            </Button>
          </div>
        </div>
      )}
    </Modal>
  );
}

function AttendanceHistoryModal({
  seasonId,
  row,
  onClose,
}: {
  seasonId: string;
  row: Row;
  onClose: () => void;
}) {
  const [entries, setEntries] = useState<AttendanceHistoryEntry[] | null>(null);

  useEffect(() => {
    getStudentAttendanceHistoryAction(row.studentId, seasonId).then(setEntries);
  }, [row.studentId, seasonId]);

  return (
    <Modal title={`مسيرة الحضور — ${row.fullName}`} onClose={onClose} maxWidth="480px">
      {!entries ? (
        <p className="text-sm text-ink-muted">جارِ التحميل...</p>
      ) : entries.length === 0 ? (
        <p className="text-sm text-ink-muted">لا توجد أيام برنامج بعد هذا الموسم.</p>
      ) : (
        <div className="space-y-(--space-2) max-h-[420px] overflow-y-auto">
          {entries.map((e) => {
            const meta = e.status ? STATUS_META[e.status] : null;
            const Icon = meta?.icon ?? Circle;
            return (
              <div
                key={e.dayDate}
                className="flex items-center justify-between rounded-(--radius-sm) border border-line px-(--space-3) py-(--space-2)"
              >
                <span className="text-sm font-semibold text-ink">
                  {hijriWeekday(e.dayDate)}
                </span>
                {meta ? (
                  <Badge tone={meta.tone as never}>
                    <Icon size={11} /> {meta.label}
                  </Badge>
                ) : (
                  <Badge tone="neutral">لم يُسجَّل</Badge>
                )}
              </div>
            );
          })}
        </div>
      )}
    </Modal>
  );
}

function SaveDot({ saving, failed }: { saving: boolean; failed: boolean }) {
  if (failed) return <span className="inline-block h-2.5 w-2.5 shrink-0 rounded-full bg-danger mx-1 align-middle" title="لم يُحفظ" />;
  if (saving)
    return (
      <span
        className="inline-block h-3 w-3 shrink-0 rounded-full border-2 border-brand-soft border-t-brand animate-spin mx-1 align-middle"
        title="جارِ الحفظ"
      />
    );
  return null;
}

/** خيارات الطالب (من الضغط على اسمه): تواصل، مسيرة الحضور، ومسح حالة اليوم إن سُجّلت خطأً. */
function StudentSheet({
  row,
  canClear,
  onClose,
  onHistory,
  onClear,
}: {
  row: Row;
  canClear: boolean;
  onClose: () => void;
  onHistory: () => void;
  onClear: () => void;
}) {
  const itemClass =
    "flex w-full items-center gap-(--space-3) h-12 px-(--space-3) rounded-(--radius-sm) text-[15px] font-semibold text-ink hover:bg-surface-sunken";
  return (
    <Modal title={row.fullName} onClose={onClose} maxWidth="420px">
      <p className="-mt-(--space-3) mb-(--space-3) text-[13px] text-ink-muted">
        #{row.code}
        {row.circleName ? ` · ${row.circleName}` : ""}
        {row.groupName ? ` · ${row.groupName}` : ""}
      </p>
      <div className="space-y-1 pb-[env(safe-area-inset-bottom)]">
        {row.guardianPhone && (
          <a href={buildWaMeLink(row.guardianPhone, "السلام عليكم")} target="_blank" rel="noopener noreferrer" className={itemClass}>
            <MessageCircle size={18} className="text-success" /> واتساب ولي الأمر
          </a>
        )}
        <button type="button" onClick={onHistory} className={itemClass}>
          <History size={18} className="text-ink-muted" /> مسيرة الحضور هذا الموسم
        </button>
        {canClear && row.status && (
          <button type="button" onClick={onClear} className={`${itemClass} text-danger`}>
            <Eraser size={18} /> مسح حالة اليوم ({STATUS_META[row.status].label})
          </button>
        )}
      </div>
    </Modal>
  );
}

function EndDayModal({
  onOpenPoints,
  rows,
  seasonId,
  dayId,
  onClose,
  programInfo,
  absentTemplate,
  lateTemplate,
  dayLabel,
  dayDate,
}: {
  onOpenPoints: () => void;
  rows: Row[];
  seasonId: string;
  dayId: string | null;
  onClose: () => void;
  programInfo: ProgramInfo;
  absentTemplate: string;
  lateTemplate: string;
  dayLabel: string;
  dayDate: string;
}) {
  const absentRows = rows.filter((r) => r.status === "absent");
  const lateRows = rows.filter((r) => r.status === "late");
  const [printOpen, setPrintOpen] = useState(false);
  const [sent, setSent] = useState<Set<string>>(new Set());
  const [autoSendState, setAutoSendState] = useState<"idle" | "sending" | "fallback" | "done">("idle");
  const [autoFailed, setAutoFailed] = useState<{ studentId: string; error: string }[]>([]);

  const buildMessage = (r: Row, template: string) =>
    fillTemplate(template, {
      name: r.fullName,
      program: programInfo.program_name,
      mosque: programInfo.mosque_name,
      // تاريخ اليوم المعروض في الكشف، لا تاريخ اليوم الحالي (قد يُرسَل عن يوم سابق)
      date: hijriDate(dayDate),
      day: dayLabel.split(" ")[0],
      circle: r.circleName ?? "",
    } as WhatsappVariables);

  const targets = [...absentRows, ...lateRows];

  const handleAutoSend = async () => {
    setAutoSendState("sending");
    const items = targets.filter((r) => r.guardianPhone).map((r) => ({
      studentId: r.studentId,
      phone: r.guardianPhone,
      message: buildMessage(r, r.status === "absent" ? absentTemplate : lateTemplate),
    }));
    const result = await bulkSendWhatsappAction(items);
    if (result.fallback) {
      setAutoSendState("fallback");
      return;
    }
    setSent(new Set(result.sent));
    setAutoFailed(result.failed);
    setAutoSendState("done");
  };

  return (
    <Modal title="ملخص إنهاء اليوم" onClose={onClose} maxWidth="600px">
      <div className="space-y-(--space-4)">
        <div className="grid grid-cols-2 gap-(--space-3)">
          <div className="rounded-(--radius-sm) bg-danger-soft p-(--space-3) text-center">
            <p className="text-[24px] font-bold text-danger">{absentRows.length}</p>
            <p className="text-[12px] font-semibold text-danger">غائب</p>
          </div>
          <div className="rounded-(--radius-sm) bg-warning-soft p-(--space-3) text-center">
            <p className="text-[24px] font-bold text-warning">{lateRows.length}</p>
            <p className="text-[12px] font-semibold text-warning">متأخر</p>
          </div>
        </div>

        {targets.length === 0 ? (
          <CardDescription>لا يوجد غياب أو تأخر لإرسال إشعارات بشأنه اليوم.</CardDescription>
        ) : (
          <div>
            {autoSendState === "idle" && (
              <Button size="sm" className="w-full mb-(--space-3)" onClick={handleAutoSend}>
                <Send size={14} /> إرسال تلقائي للجميع
              </Button>
            )}
            {autoSendState === "sending" && (
              <div className="flex items-center justify-center gap-2 mb-(--space-3) text-sm font-semibold text-ink-muted">
                <Loader2 size={16} className="animate-spin" /> جارِ الإرسال...
              </div>
            )}
            {autoSendState === "fallback" && (
              <p className="text-[12px] text-warning font-semibold mb-(--space-3) bg-warning-soft rounded-(--radius-sm) px-(--space-3) py-(--space-2)">
                Cloud API غير مفعّل أو غير مهيّأ — استخدم الروابط اليدوية أدناه (واحداً تلو الآخر).
              </p>
            )}
            {autoSendState === "done" && (
              <p className="text-[12px] text-brand font-semibold mb-(--space-3) bg-brand-soft rounded-(--radius-sm) px-(--space-3) py-(--space-2)">
                تم إرسال {sent.size} رسالة تلقائياً{autoFailed.length > 0 ? ` — فشل ${autoFailed.length}` : ""}.
              </p>
            )}

            <p className="text-[13px] font-bold text-ink mb-(--space-2)">
              إرسال يدوي (يُفتح رابط لكل ولي أمر — واحد تلو الآخر)
            </p>
            <div className="space-y-(--space-2) max-h-[300px] overflow-y-auto">
              {targets.map((r) => {
                const template = r.status === "absent" ? absentTemplate : lateTemplate;
                const isSent = sent.has(r.studentId);
                return (
                  <div
                    key={r.studentId}
                    className="flex items-center justify-between rounded-(--radius-sm) border border-line px-(--space-3) py-(--space-2)"
                  >
                    <div>
                      <p className="text-sm font-semibold text-ink">{r.fullName}</p>
                      <Badge tone={r.status === "absent" ? "danger" : "warning"}>
                        {r.status === "absent" ? "غائب" : "متأخر"}
                      </Badge>
                    </div>
                    {!r.guardianPhone ? (
                      <span className="text-[12px] font-semibold text-ink-faint">لا يوجد رقم</span>
                    ) : (
                    <a
                      href={buildWaMeLink(r.guardianPhone, buildMessage(r, template))}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => setSent((prev) => new Set(prev).add(r.studentId))}
                      className="flex items-center gap-1 h-9 px-3 rounded-(--radius-sm) border-bold border-line-strong text-sm font-semibold"
                      style={
                        isSent
                          ? { backgroundColor: "var(--color-brand-soft)", color: "var(--color-brand-hover)" }
                          : { color: "var(--color-brand)" }
                      }
                    >
                      <MessageCircle size={14} /> {isSent ? "أُرسل" : "إرسال"}
                    </a>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        <div className="flex items-center justify-between pt-(--space-2)">
          <Button variant="outline" onClick={() => setPrintOpen(true)} disabled={!dayId}>
            <Printer size={16} /> طباعة حضور اليوم
          </Button>
          <div className="flex items-center gap-(--space-2)">
            <Button variant="ghost" className="md:hidden" onClick={onOpenPoints}>
              <Settings2 size={16} /> النقاط
            </Button>
            <Button onClick={onClose}>تم</Button>
          </div>
        </div>
      </div>
      {printOpen && dayId && <PrintAttendanceModal seasonId={seasonId} dayId={dayId} dayLabel={dayLabel} onClose={() => setPrintOpen(false)} />}
    </Modal>
  );
}

function PrintAttendanceModal({
  seasonId,
  dayId,
  dayLabel,
  onClose,
}: {
  seasonId: string;
  dayId: string;
  dayLabel: string;
  onClose: () => void;
}) {
  const [circles, setCircles] = useState<AttendancePrintCircle[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    getAttendancePrintCirclesAction(seasonId).then(setCircles);
  }, [seasonId]);

  const download = async (c: AttendancePrintCircle) => {
    const key = c.circleId ?? "none";
    setBusy(key);
    try {
      const res = await fetch(`/api/print/attendance?dayId=${dayId}&circleId=${key}`);
      if (!res.ok) throw new Error("failed");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `حضور_${c.circleName}_${dayLabel.replace(/\//g, "-")}.pdf`;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      window.alert(`تعذّر إنشاء ملف حلقة ${c.circleName}`);
    }
    setBusy(null);
  };

  const downloadAll = async () => {
    for (const c of circles ?? []) await download(c);
  };

  return (
    <div className="fixed inset-0 z-[60] bg-ink/60 flex items-center justify-center p-(--space-4)" onClick={onClose}>
      <div
        className="bg-surface-raised rounded-(--radius-lg) border-bold border-line-strong max-w-[560px] w-full max-h-[85vh] overflow-y-auto p-(--space-6)"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-(--space-4)">
          <div>
            <p className="text-[16px] font-bold text-ink">طباعة حضور اليوم</p>
            <CardDescription>{dayLabel} — ملف PDF (A4) منفصل لكل حلقة</CardDescription>
          </div>
          <Button size="sm" variant="outline" onClick={onClose}>
            <X size={14} />
          </Button>
        </div>
        {!circles ? (
          <div className="flex items-center justify-center py-(--space-8)">
            <LottieLoader size={80} label="جارِ التحميل..." />
          </div>
        ) : circles.length === 0 ? (
          <p className="text-sm text-ink-muted text-center py-(--space-8)">لا توجد حلقات.</p>
        ) : (
          <>
            <div className="flex justify-end mb-(--space-3)">
              <Button size="sm" onClick={downloadAll} disabled={busy !== null}>
                <Download size={14} /> تحميل كل الملفات
              </Button>
            </div>
            <div className="space-y-(--space-2)">
              {circles.map((c) => (
                <div key={c.circleId ?? "none"} className="flex items-center justify-between rounded-(--radius-sm) border border-line px-(--space-3) py-(--space-2)">
                  <div>
                    <p className="text-sm font-bold text-ink">{c.circleName}</p>
                    <p className="text-[12px] text-ink-muted">{c.count} طالب</p>
                  </div>
                  <Button size="sm" variant="outline" onClick={() => download(c)} disabled={busy !== null}>
                    {busy === (c.circleId ?? "none") ? <Loader2 size={13} className="animate-spin" /> : <Download size={13} />} تحميل PDF
                  </Button>
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
