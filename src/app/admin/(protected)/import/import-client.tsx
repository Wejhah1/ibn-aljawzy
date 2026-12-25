"use client";

import { useMemo, useRef, useState } from "react";
import Link from "next/link";
const loadXlsx = () => import("xlsx");
import { Card, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge, type BadgeTone } from "@/components/ui/badge";
import {
  importStudentsChunkAction,
  finishImportAction,
  getStudentsForUpdateTemplateAction,
  type ChunkResult,
  type RowOutcome,
} from "./actions";
import {
  FIELD_LABELS,
  ID_TYPE_LABELS,
  analyzeRows,
  circleKey,
  extractRawRows,
  inspectSheet,
  normalizeStudentRow,
  presentFields,
  type AnalyzedRow,
  type FieldKey,
  type ImportMode,
  type RawStudentRow,
  type RowStatus,
  type SheetCandidate,
} from "@/lib/student-import";
import {
  UploadCloud,
  FileSpreadsheet,
  CheckCircle2,
  AlertTriangle,
  Download,
  UserPlus,
  RefreshCw,
  XCircle,
  Copy,
  Info,
  Layers,
} from "lucide-react";

const CHUNK_SIZE = 40;

const STATUS_META: Record<RowStatus, { label: string; tone: BadgeTone }> = {
  ready: { label: "جاهز", tone: "success" },
  warning: { label: "تنبيه", tone: "warning" },
  duplicate: { label: "مكرر", tone: "neutral" },
  error: { label: "لن يُستورد", tone: "danger" },
};

type Filter = "all" | RowStatus;

/** أعمدة القالب بنفس ترتيب نموذج التسجيل (Google Form) */
const NEW_TEMPLATE_HEADERS = [
  "الاسم الأول",
  "الاسم الثاني",
  "اسم العائلة",
  "الجنسية",
  "رقم الهوية / الإقامة (اختياري)",
  "رقم جوال ولي الأمر",
  "تاريخ الميلاد",
  "الحلقة",
  "المجموعة (اختياري)",
  "ملاحظات (اختياري)",
];

const UPDATE_TEMPLATE_HEADERS = [
  "الكود",
  "الاسم الأول",
  "الاسم الثاني",
  "اسم العائلة",
  "الجنسية",
  "نوع الهوية",
  "رقم الهوية / الإقامة",
  "رقم جوال ولي الأمر",
  "تاريخ الميلاد",
  "الحلقة",
  "المجموعة",
  "اسم ولي الأمر",
  "صلة القرابة",
  "الرقم الشخصي",
  "العنوان",
  "ملاحظات",
];

interface LoadedFile {
  name: string;
  sheets: { candidate: SheetCandidate; aoa: unknown[][] }[];
  selected: string;
}

interface FinalReport {
  created: number;
  updated: number;
  circlesCreated: string[];
  groupsCreated: string[];
  skipped: RowOutcome[];
  errors: RowOutcome[];
  codes: Map<number, string>;
}

export function ImportClient({
  currentSeason,
  existingCircles,
}: {
  currentSeason: { id: string; name: string } | null;
  existingCircles: string[];
}) {
  const [mode, setMode] = useState<ImportMode>("new");
  const [file, setFile] = useState<LoadedFile | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [includeWarnings, setIncludeWarnings] = useState(true);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [report, setReport] = useState<FinalReport | null>(null);
  const [readError, setReadError] = useState("");
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const reset = () => {
    setFile(null);
    setReport(null);
    setReadError("");
    setFilter("all");
    if (inputRef.current) inputRef.current.value = "";
  };

  const switchMode = (m: ImportMode) => {
    setMode(m);
    reset();
  };

  // ---------------- قراءة الملف ----------------
  const handleFile = async (f: File) => {
    reset();
    try {
      const XLSX = await loadXlsx();
      const wb = XLSX.read(await f.arrayBuffer(), { type: "array" });
      const sheets = wb.SheetNames.map((name) => {
        const aoa = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[name], { header: 1, raw: true, defval: "" });
        return { candidate: inspectSheet(name, aoa), aoa };
      }).filter((s) => s.candidate.headerRowIndex >= 0);

      if (sheets.length === 0) {
        setReadError("لم نجد في الملف ورقة تحتوي أعمدة الطلاب (الاسم، جوال ولي الأمر...). استخدم القالب.");
        return;
      }
      const best = [...sheets].sort((a, b) => b.candidate.score - a.candidate.score)[0];
      setFile({ name: f.name, sheets, selected: best.candidate.name });
    } catch {
      setReadError("تعذّرت قراءة الملف. تأكد أنه ملف Excel صالح (.xlsx).");
    }
  };

  const sheet = file?.sheets.find((s) => s.candidate.name === file.selected) ?? null;

  const rawRows: RawStudentRow[] = useMemo(
    () => (sheet ? extractRawRows(sheet.aoa, sheet.candidate) : []),
    [sheet]
  );
  const fields = useMemo(() => presentFields(rawRows), [rawRows]);
  const analyzed: AnalyzedRow[] = useMemo(
    () => analyzeRows(rawRows.map((r) => normalizeStudentRow(r, { mode })), mode),
    [rawRows, mode]
  );

  const counts = useMemo(() => {
    const c: Record<RowStatus, number> = { ready: 0, warning: 0, duplicate: 0, error: 0 };
    for (const r of analyzed) c[r.status]++;
    return c;
  }, [analyzed]);

  const toImport = analyzed.filter((r) => r.status === "ready" || (includeWarnings && r.status === "warning"));

  const circleSummary = useMemo(() => {
    const existingKeys = new Map(existingCircles.map((n) => [circleKey(n), n]));
    const map = new Map<string, { name: string; count: number; existing: string | null }>();
    for (const r of toImport) {
      const name = r.data.circle_name;
      if (!name) continue;
      const k = circleKey(name);
      const entry = map.get(k) ?? { name, count: 0, existing: existingKeys.get(k) ?? null };
      entry.count++;
      map.set(k, entry);
    }
    return [...map.values()].sort((a, b) => b.count - a.count);
  }, [toImport, existingCircles]);
  const withoutCircle = toImport.filter((r) => !r.data.circle_name).length;

  const visible = filter === "all" ? analyzed : analyzed.filter((r) => r.status === filter);

  // ---------------- الاستيراد على دفعات ----------------
  const runImport = async () => {
    if (toImport.length === 0) return;
    const rawBySource = new Map(rawRows.map((r) => [r.sourceRow, r]));
    const payload = toImport
      .map((r) => {
        const raw = rawBySource.get(r.sourceRow);
        if (!raw || !r.rawPatch) return raw;
        const notes = [raw.notes, r.rawPatch.notes].filter(Boolean).join(" — ") || undefined;
        return { ...raw, ...r.rawPatch, notes };
      })
      .filter((r): r is RawStudentRow => !!r);

    const final: FinalReport = {
      created: 0,
      updated: 0,
      circlesCreated: [],
      groupsCreated: [],
      skipped: [],
      errors: [],
      codes: new Map(),
    };
    setReport(null);
    setProgress({ done: 0, total: payload.length });

    for (let i = 0; i < payload.length; i += CHUNK_SIZE) {
      const chunk = payload.slice(i, i + CHUNK_SIZE);
      let res: ChunkResult;
      try {
        res = await importStudentsChunkAction(chunk, currentSeason?.id ?? null, mode, fields);
      } catch (err) {
        const message = err instanceof Error ? err.message : "انقطع الاتصال";
        res = {
          created: 0,
          updated: 0,
          circlesCreated: [],
          groupsCreated: [],
          skipped: [],
          createdCodes: [],
          errors: chunk.map((c) => ({ row: c.sourceRow, name: "", message: "تعذّر الإرسال: " + message })),
        };
      }
      final.created += res.created;
      final.updated += res.updated;
      final.circlesCreated.push(...res.circlesCreated);
      final.groupsCreated.push(...res.groupsCreated);
      final.skipped.push(...res.skipped);
      final.errors.push(...res.errors);
      for (const c of res.createdCodes) final.codes.set(c.row, c.code);
      setProgress({ done: Math.min(i + chunk.length, payload.length), total: payload.length });
    }

    await finishImportAction({
      mode,
      fileName: file?.name ?? "",
      created: final.created,
      updated: final.updated,
      skipped: final.skipped.length,
      errors: final.errors.length,
    }).catch(() => undefined);

    setProgress(null);
    setReport(final);
  };

  // ---------------- القوالب والتقارير ----------------
  const downloadTemplate = async () => {
    const XLSX = await loadXlsx();
    const wb = XLSX.utils.book_new();
    wb.Workbook = { Views: [{ RTL: true }] };

    let header: string[];
    let data: (string | number)[][] = [];
    if (mode === "update") {
      header = UPDATE_TEMPLATE_HEADERS;
      const students = await getStudentsForUpdateTemplateAction(currentSeason?.id ?? null);
      data = students.map((s) => [
        s.code,
        s.first_name,
        s.father_name,
        s.family_name,
        s.nationality,
        s.id_type,
        s.national_id,
        s.guardian_phone,
        s.birth_date,
        s.circle_name,
        s.group_name,
        s.guardian_name,
        s.guardian_relation,
        s.personal_number,
        s.address,
        s.notes,
      ]);
    } else {
      header = NEW_TEMPLATE_HEADERS;
    }
    const ws = XLSX.utils.aoa_to_sheet([header, ...data]);
    ws["!cols"] = header.map((h) => ({ wch: Math.max(14, h.length + 4) }));
    XLSX.utils.book_append_sheet(wb, ws, "الطلاب");

    const help: string[][] = [
      ["تعليمات تعبئة القالب"],
      [""],
      ["• الأعمدة بنفس ترتيب نموذج التسجيل، ويمكنك أيضاً رفع ملف تصدير Google Forms مباشرة كما هو."],
      ["• الإلزامي: الاسم الأول واسم العائلة، ورقم جوال ولي الأمر."],
      ["• رقم الهوية اختياري، ونوعه يُستنتج تلقائياً: 1 هوية وطنية، 2 إقامة، 3 أو 4 رقم حدود، وما فيه أحرف = جواز."],
      ["• الأرقام الهندية (٠١٢٣) تُحوَّل تلقائياً إلى إنجليزية، والجوال يُوحَّد بصيغة 05XXXXXXXX (حتى لو كُتب بدون صفر أو بـ 966)."],
      ["• تاريخ الميلاد: تاريخ Excel أو نص مثل 2015-03-20 أو 20/03/2015، ويُقبل الهجري مثل 1436/05/29هـ."],
      ["• الحلقة: اكتب اسمها كما في الموقع — إن لم تكن موجودة ستُنشأ تلقائياً."],
      ["• التكرار (نفس الاسم ونفس الجوال) يُكتشف تلقائياً ويُعتمد الإدخال الأحدث."],
      ...(mode === "update"
        ? [
            [""],
            ["• وضع التحديث: لا تغيّر عمود الكود. أي عمود تحذفه من الملف لن يُمسّ في الموقع."],
            ["• ترك خانة الحلقة فارغة لا يغيّر حلقة الطالب الحالية."],
          ]
        : []),
      [""],
      ["الحلقات الحالية في الموقع:"],
      ...existingCircles.map((c) => [c]),
    ];
    const helpWs = XLSX.utils.aoa_to_sheet(help);
    helpWs["!cols"] = [{ wch: 110 }];
    XLSX.utils.book_append_sheet(wb, helpWs, "تعليمات");

    XLSX.writeFile(wb, mode === "new" ? "قالب_استيراد_طلاب_جدد.xlsx" : "قالب_تحديث_بيانات_الطلاب.xlsx");
  };

  const downloadReport = async () => {
    if (!report) return;
    const errorByRow = new Map(report.errors.map((e) => [e.row, e.message]));
    const skippedByRow = new Map(report.skipped.map((e) => [e.row, e.message]));
    const imported = new Set(toImport.map((r) => r.sourceRow));
    const rows = analyzed.map((r) => {
      let outcome: string;
      if (errorByRow.has(r.sourceRow)) outcome = "فشل: " + errorByRow.get(r.sourceRow);
      else if (skippedByRow.has(r.sourceRow)) outcome = "تُخطّي: " + skippedByRow.get(r.sourceRow);
      else if (imported.has(r.sourceRow)) outcome = mode === "new" ? "أُضيف" : "حُدّث";
      else outcome = r.status === "duplicate" ? "مكرر — لم يُستورد" : r.status === "error" ? "لم يُستورد" : "لم يُستورد (تنبيه)";
      return [
        r.sourceRow,
        outcome,
        report.codes.get(r.sourceRow) ?? r.data.code ?? "",
        r.data.full_name,
        r.data.guardian_phone,
        r.data.national_id ?? "",
        r.data.national_id ? ID_TYPE_LABELS[r.data.id_type] : "",
        r.data.birth_date ?? "",
        r.data.nationality ?? "",
        r.data.circle_name ?? "",
        r.issues.map((i) => i.message).join(" | "),
      ];
    });
    const header = ["الصف في الملف", "النتيجة", "الكود", "الاسم", "الجوال", "رقم الهوية", "نوع الهوية", "الميلاد", "الجنسية", "الحلقة", "ملاحظات الفحص"];
    const XLSX = await loadXlsx();
    const wb = XLSX.utils.book_new();
    wb.Workbook = { Views: [{ RTL: true }] };
    const ws = XLSX.utils.aoa_to_sheet([header, ...rows]);
    ws["!cols"] = [8, 22, 7, 28, 13, 14, 10, 11, 10, 30, 70].map((wch) => ({ wch }));
    XLSX.utils.book_append_sheet(wb, ws, "تقرير الاستيراد");
    XLSX.writeFile(wb, `تقرير_الاستيراد_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  const importing = progress !== null;
  const unknownHeaders =
    sheet?.aoa[sheet.candidate.headerRowIndex]
      ?.map((h, i) => (sheet.candidate.columns[i] ? null : String(h ?? "").trim()))
      .filter((h): h is string => !!h) ?? [];

  return (
    <div className="space-y-(--space-6)">
      {/* اختيار الوضع */}
      <div className="flex items-center gap-(--space-2)">
        {(
          [
            ["new", "استيراد طلاب جدد", UserPlus],
            ["update", "تحديث طلاب حاليين", RefreshCw],
          ] as const
        ).map(([m, label, Icon]) => (
          <button
            key={m}
            onClick={() => switchMode(m)}
            disabled={importing}
            className={`flex-1 h-14 rounded-(--radius-sm) border-bold text-sm font-bold flex items-center justify-center gap-2 ${
              mode === m ? "bg-brand text-on-brand border-line-strong shadow-brutal-sm" : "bg-surface-raised text-ink-muted border-line-strong"
            }`}
          >
            <Icon size={16} /> {label}
          </button>
        ))}
      </div>

      <Card className={mode === "new" ? "border-brand" : "border-info"}>
        <CardDescription className="leading-7">
          {mode === "new" ? (
            <>
              ارفع ملف تسجيل الطلاب كما هو (تصدير Google Forms أو القالب). يكتشف الموقع ورقة الطلاب والأعمدة تلقائياً، ويولّد
              كوداً لكل طالب. الأرقام الهندية تُحوَّل لإنجليزية، والجوال يُوحَّد، والتكرار يُكتشف قبل الحفظ.
            </>
          ) : (
            <>
              حمّل قالب بيانات الطلاب الحاليين، عدّل ما تريد ثم ارفعه. المطابقة بعمود &quot;الكود&quot;، والأعمدة غير الموجودة في
              الملف لا تُمسّ.
            </>
          )}{" "}
          الحلقات والمجموعات غير الموجودة تُنشأ تلقائياً.
        </CardDescription>
        {!currentSeason && (
          <p className="mt-(--space-2) text-[13px] font-semibold text-warning flex items-center gap-1">
            <AlertTriangle size={14} /> لا يوجد موسم حالي — لن يُسجَّل الطلاب في أي حلقة. أنشئ موسماً أولاً من صفحة المواسم.
          </p>
        )}
      </Card>

      {/* 1. رفع الملف */}
      <Card>
        <div className="flex items-center justify-between gap-(--space-2) mb-(--space-4) flex-wrap">
          <CardTitle>1. رفع الملف</CardTitle>
          <Button size="sm" variant="outline" onClick={downloadTemplate} disabled={importing}>
            <Download size={14} /> {mode === "update" ? "تحميل قالب بيانات الطلاب" : "تحميل القالب"}
          </Button>
        </div>
        <label
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            const f = e.dataTransfer.files?.[0];
            if (f && !importing) handleFile(f);
          }}
          className={`flex flex-col items-center justify-center gap-(--space-2) rounded-(--radius-md) border-bold border-dashed border-line-strong h-32 cursor-pointer transition-colors ${
            dragging ? "bg-brand-soft" : "bg-surface-sunken hover:bg-brand-soft"
          }`}
        >
          <UploadCloud size={24} className="text-ink-muted" />
          <span className="text-sm font-semibold text-ink-muted text-center px-2">
            {file?.name || "اضغط لاختيار ملف Excel أو اسحبه هنا"}
          </span>
          <input
            ref={inputRef}
            type="file"
            accept=".xlsx,.xls,.csv"
            className="hidden"
            disabled={importing}
            onChange={(e) => e.target.files?.[0] && handleFile(e.target.files[0])}
          />
        </label>
        {readError && (
          <p className="mt-(--space-3) text-[13px] font-semibold text-danger flex items-center gap-1">
            <XCircle size={14} /> {readError}
          </p>
        )}

        {file && sheet && (
          <div className="mt-(--space-4) space-y-(--space-3)">
            {file.sheets.length > 1 && (
              <div className="flex items-center gap-(--space-2) flex-wrap">
                <Layers size={14} className="text-ink-muted" />
                <span className="text-[13px] text-ink-muted">الورقة:</span>
                {file.sheets.map((s) => (
                  <button
                    key={s.candidate.name}
                    disabled={importing}
                    onClick={() => {
                      setFile({ ...file, selected: s.candidate.name });
                      setReport(null);
                    }}
                    className={`h-8 px-3 rounded-(--radius-sm) border text-[13px] font-semibold ${
                      s.candidate.name === file.selected
                        ? "border-brand bg-brand-soft text-brand-hover"
                        : "border-line text-ink-muted hover:bg-surface-sunken"
                    }`}
                  >
                    {s.candidate.name} ({s.candidate.dataRows})
                  </button>
                ))}
              </div>
            )}
            <div className="flex items-start gap-(--space-2) flex-wrap">
              <span className="text-[13px] text-ink-muted pt-0.5">الأعمدة المعروفة:</span>
              {sheet.candidate.recognized
                .filter((k) => k !== "submitted_at")
                .map((k: FieldKey) => (
                  <Badge key={k} tone="success">
                    {FIELD_LABELS[k]}
                  </Badge>
                ))}
              {unknownHeaders.map((h) => (
                <Badge key={h} tone="neutral" title="عمود غير معروف — سيُتجاهل">
                  <span className="line-through opacity-70">{h}</span>
                </Badge>
              ))}
            </div>
          </div>
        )}
      </Card>

      {/* 2. المعاينة */}
      {file && sheet && analyzed.length > 0 && (
        <Card>
          <div className="flex items-center gap-(--space-2) mb-(--space-4)">
            <FileSpreadsheet size={18} className="text-brand" />
            <CardTitle>2. فحص البيانات ({analyzed.length} صف)</CardTitle>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-(--space-2) mb-(--space-4)">
            {(["ready", "warning", "duplicate", "error"] as RowStatus[]).map((s) => (
              <button
                key={s}
                onClick={() => setFilter(filter === s ? "all" : s)}
                className={`rounded-(--radius-sm) border p-(--space-3) text-right transition-colors ${
                  filter === s ? "border-line-strong bg-surface-sunken" : "border-line hover:bg-surface-sunken"
                }`}
              >
                <div className="text-[22px] font-bold text-ink leading-none">{counts[s]}</div>
                <div className="mt-1">
                  <Badge tone={STATUS_META[s].tone}>{STATUS_META[s].label}</Badge>
                </div>
              </button>
            ))}
          </div>

          {mode === "new" && circleSummary.length > 0 && (
            <div className="mb-(--space-4) rounded-(--radius-sm) border border-line p-(--space-3)">
              <p className="text-[13px] font-bold text-ink mb-(--space-2)">
                توزيع الحلقات{currentSeason ? ` في ${currentSeason.name}` : ""}
              </p>
              <div className="flex flex-wrap gap-(--space-2)">
                {circleSummary.map((c) => (
                  <span key={c.name} className="inline-flex items-center gap-1 text-[13px] rounded-(--radius-sm) bg-surface-sunken px-2 py-1">
                    <span className="font-semibold">{c.existing ?? c.name}</span>
                    <span className="text-ink-muted">· {c.count}</span>
                    {!c.existing && <Badge tone="brand">جديدة</Badge>}
                  </span>
                ))}
                {withoutCircle > 0 && (
                  <span className="text-[13px] rounded-(--radius-sm) bg-warning-soft text-warning px-2 py-1">
                    بدون حلقة · {withoutCircle}
                  </span>
                )}
              </div>
            </div>
          )}

          <div className="flex items-center justify-between gap-(--space-2) mb-(--space-2) flex-wrap">
            <div className="flex items-center gap-1 text-[13px]">
              {(["all", "ready", "warning", "duplicate", "error"] as Filter[]).map((f) => (
                <button
                  key={f}
                  onClick={() => setFilter(f)}
                  className={`h-8 px-3 rounded-(--radius-sm) font-semibold ${
                    filter === f ? "bg-ink text-surface-raised" : "text-ink-muted hover:bg-surface-sunken"
                  }`}
                >
                  {f === "all" ? `الكل (${analyzed.length})` : `${STATUS_META[f].label} (${counts[f]})`}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-auto max-h-[560px] rounded-(--radius-sm) border border-line">
            <table className="w-full text-[13px]">
              <thead className="bg-surface-sunken sticky top-0 z-10">
                <tr>
                  <th className="p-(--space-2) text-right font-semibold w-10">#</th>
                  <th className="p-(--space-2) text-right font-semibold">الحالة</th>
                  {mode === "update" && <th className="p-(--space-2) text-right font-semibold">الكود</th>}
                  <th className="p-(--space-2) text-right font-semibold">الاسم</th>
                  <th className="p-(--space-2) text-right font-semibold">جوال ولي الأمر</th>
                  <th className="p-(--space-2) text-right font-semibold">الهوية</th>
                  <th className="p-(--space-2) text-right font-semibold">الميلاد</th>
                  <th className="p-(--space-2) text-right font-semibold">الجنسية</th>
                  <th className="p-(--space-2) text-right font-semibold">الحلقة</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((r) => {
                  const shownIssues = r.issues.filter((i) => i.level !== "info" || r.status === "duplicate");
                  const infos = r.issues.filter((i) => i.level === "info" && r.status !== "duplicate");
                  return (
                    <tr
                      key={r.sourceRow}
                      className={`border-t border-line align-top ${r.status === "duplicate" || r.status === "error" ? "opacity-70" : ""}`}
                    >
                      <td className="p-(--space-2) text-ink-muted tabular-nums">{r.sourceRow}</td>
                      <td className="p-(--space-2)">
                        <Badge tone={STATUS_META[r.status].tone}>{STATUS_META[r.status].label}</Badge>
                      </td>
                      {mode === "update" && <td className="p-(--space-2) tabular-nums">{r.data.code ?? "—"}</td>}
                      <td className="p-(--space-2) min-w-[200px]">
                        <div className="font-semibold text-ink">{r.data.full_name || "—"}</div>
                        {shownIssues.map((i, k) => (
                          <div
                            key={k}
                            className={`text-[12px] mt-0.5 flex items-start gap-1 ${
                              i.level === "error" ? "text-danger" : i.level === "warning" ? "text-warning" : "text-ink-muted"
                            }`}
                          >
                            {i.level === "error" ? (
                              <XCircle size={11} className="mt-[3px] shrink-0" />
                            ) : i.level === "warning" ? (
                              <AlertTriangle size={11} className="mt-[3px] shrink-0" />
                            ) : (
                              <Copy size={11} className="mt-[3px] shrink-0" />
                            )}
                            {i.message}
                          </div>
                        ))}
                        {infos.map((i, k) => (
                          <div key={`i${k}`} className="text-[12px] mt-0.5 text-ink-muted flex items-start gap-1">
                            <Info size={11} className="mt-[3px] shrink-0" /> {i.message}
                          </div>
                        ))}
                      </td>
                      <td className="p-(--space-2) tabular-nums whitespace-nowrap" dir="ltr">
                        {r.data.guardian_phone || "—"}
                      </td>
                      <td className="p-(--space-2) whitespace-nowrap">
                        {r.data.national_id ? (
                          <>
                            <span className="tabular-nums" dir="ltr">
                              {r.data.national_id}
                            </span>
                            <div className="text-[11px] text-ink-muted">{ID_TYPE_LABELS[r.data.id_type]}</div>
                          </>
                        ) : (
                          <span className="text-ink-muted">—</span>
                        )}
                      </td>
                      <td className="p-(--space-2) tabular-nums whitespace-nowrap">{r.data.birth_date ?? "—"}</td>
                      <td className="p-(--space-2) whitespace-nowrap">{r.data.nationality ?? "—"}</td>
                      <td className="p-(--space-2) min-w-[140px]">{r.data.circle_name ?? "—"}</td>
                    </tr>
                  );
                })}
                {visible.length === 0 && (
                  <tr>
                    <td colSpan={9} className="p-(--space-6) text-center text-ink-muted">
                      لا توجد صفوف بهذه الحالة
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <div className="mt-(--space-4) flex items-center justify-between gap-(--space-3) flex-wrap">
            <label className="flex items-center gap-2 text-[13px] font-semibold text-ink cursor-pointer">
              <input
                type="checkbox"
                checked={includeWarnings}
                onChange={(e) => setIncludeWarnings(e.target.checked)}
                disabled={importing}
                className="size-4 accent-(--color-brand)"
              />
              استيراد الصفوف التي عليها تنبيهات أيضاً ({counts.warning})
            </label>
            <Button onClick={runImport} disabled={importing || toImport.length === 0}>
              {importing
                ? `جارِ الحفظ... ${progress!.done}/${progress!.total}`
                : mode === "new"
                  ? `استيراد ${toImport.length} طالب`
                  : `تحديث ${toImport.length} طالب`}
            </Button>
          </div>

          {importing && (
            <div className="mt-(--space-3) h-2 rounded-full bg-surface-sunken overflow-hidden">
              <div
                className="h-full bg-brand transition-all duration-300"
                style={{ width: `${(progress!.done / Math.max(1, progress!.total)) * 100}%` }}
              />
            </div>
          )}
          {currentSeason && mode === "new" && !importing && (
            <CardDescription className="mt-(--space-2)">
              سيُسجَّل الطلاب الجدد في الموسم الحالي: {currentSeason.name}. الصفوف المكررة والخاطئة لا تُستورد.
            </CardDescription>
          )}
        </Card>
      )}

      {/* 3. النتيجة */}
      {report && (
        <Card className={report.errors.length > 0 ? "border-warning" : "border-brand"}>
          <div className="flex items-center justify-between gap-(--space-2) mb-(--space-3) flex-wrap">
            <div className="flex items-center gap-(--space-2)">
              <CheckCircle2 size={18} className="text-brand" />
              <CardTitle>3. نتيجة الاستيراد</CardTitle>
            </div>
            <Button size="sm" variant="outline" onClick={downloadReport}>
              <Download size={14} /> تحميل تقرير مفصّل
            </Button>
          </div>
          <div className="flex items-center gap-(--space-2) flex-wrap mb-(--space-3)">
            {mode === "new" ? (
              <Badge tone="success">{report.created} طالب أُضيف</Badge>
            ) : (
              <Badge tone="info">{report.updated} طالب حُدّث</Badge>
            )}
            {report.circlesCreated.length > 0 && <Badge tone="brand">{report.circlesCreated.length} حلقة أُنشئت</Badge>}
            {report.groupsCreated.length > 0 && <Badge tone="brand">{report.groupsCreated.length} مجموعة أُنشئت</Badge>}
            {report.skipped.length > 0 && <Badge tone="neutral">{report.skipped.length} موجود مسبقاً</Badge>}
            {report.errors.length > 0 && <Badge tone="danger">{report.errors.length} فشل</Badge>}
          </div>
          {report.circlesCreated.length > 0 && (
            <p className="text-[13px] text-ink-muted mb-(--space-2)">الحلقات الجديدة: {report.circlesCreated.join("، ")}</p>
          )}
          {[...report.errors.map((e) => ({ ...e, kind: "error" as const })), ...report.skipped.map((e) => ({ ...e, kind: "skip" as const }))]
            .sort((a, b) => a.row - b.row)
            .map((e, i) => (
              <p
                key={i}
                className={`text-[12px] flex items-center gap-1 ${e.kind === "error" ? "text-danger" : "text-ink-muted"}`}
              >
                {e.kind === "error" ? <AlertTriangle size={11} /> : <Info size={11} />} صف {e.row}
                {e.name ? ` (${e.name})` : ""}: {e.message}
              </p>
            ))}
          <div className="mt-(--space-4) flex gap-(--space-2) flex-wrap">
            <Link href="/admin/students">
              <Button size="sm">عرض الطلاب</Button>
            </Link>
            <Link href="/admin/circles">
              <Button size="sm" variant="secondary">
                عرض الحلقات
              </Button>
            </Link>
          </div>
        </Card>
      )}
    </div>
  );
}
