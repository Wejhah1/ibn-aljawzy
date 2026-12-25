"use client";

import { Button } from "@/components/ui/button";
import type { ProgramInfo } from "@/lib/settings";
import type { SortKey } from "./page";
import { Printer } from "lucide-react";
import { hijriFull } from "@/lib/date";

interface ReportRow {
  studentId: string;
  code: string;
  fullName: string;
  circleName: string | null;
  groupName: string | null;
  present: number;
  late: number;
  excused: number;
  absent: number;
  attendanceRate: number;
  points: number;
  flags: string[];
}

interface Summary {
  totalPoints: number;
  avgAttendance: number;
  absent: number;
  excused: number;
  late: number;
  present: number;
  studentCount: number;
}

interface CircleStat {
  name: string;
  avgPoints: number;
  avgAttendance: number;
  count: number;
}

interface AttendanceBucket {
  label: string;
  count: number;
}

const SORT_OPTIONS: { value: SortKey; label: string }[] = [
  { value: "name", label: "أبجدي (الاسم)" },
  { value: "circle", label: "حسب الحلقة" },
  { value: "points", label: "الأعلى نقاطاً" },
  { value: "attendance", label: "الأعلى حضوراً" },
];

export function ClassicReportClient({
  season,
  programInfo,
  seasonName,
  startDate,
  endDate,
  seasonStart,
  seasonEnd,
  dayCount,
  circles,
  groups,
  selectedCircle,
  selectedGroup,
  sort,
  rows,
  summary,
  circleStats,
  attendanceBuckets,
}: {
  /** يُحمل مع النموذج حين يُعرض موسم سابق */
  season: string;
  programInfo: ProgramInfo;
  seasonName: string;
  startDate: string;
  endDate: string;
  seasonStart: string;
  seasonEnd: string;
  dayCount: number;
  circles: { id: string; name: string }[];
  groups: { id: string; name: string }[];
  selectedCircle: string;
  selectedGroup: string;
  sort: SortKey;
  rows: ReportRow[];
  summary: Summary;
  circleStats: CircleStat[];
  attendanceBuckets: AttendanceBucket[];
}) {
  const fmt = (d: string) =>
    hijriFull(d);

  return (
    <main className="p-(--space-4) md:p-(--space-8)">
      <style>{`@media print { @page { size: A4; margin: 10mm; } }`}</style>

      <div className="print:hidden mb-(--space-6)">
        <div className="flex items-center justify-between flex-wrap gap-(--space-3) mb-(--space-4)">
          <div>
            <h1 className="text-[22px] leading-[30px] font-bold text-ink">{seasonName}</h1>
            <p className="text-sm text-ink-muted mt-1">{rows.length} طالب</p>
          </div>
          <Button onClick={() => window.print()}>
            <Printer size={16} /> طباعة
          </Button>
        </div>
        <form method="get" className="flex flex-wrap gap-(--space-3) rounded-(--radius-md) border border-line bg-surface-raised p-(--space-4)">
          {season && <input type="hidden" name="season" value={season} />}
          <div>
            <label className="block text-[12px] font-semibold text-ink-muted mb-1">من تاريخ</label>
            <input
              type="date"
              name="from"
              min={seasonStart}
              max={seasonEnd}
              defaultValue={startDate}
              className="h-11 rounded-(--radius-sm) border border-line bg-surface-raised px-(--space-3) text-sm text-ink"
            />
          </div>
          <div>
            <label className="block text-[12px] font-semibold text-ink-muted mb-1">إلى تاريخ</label>
            <input
              type="date"
              name="to"
              min={seasonStart}
              max={seasonEnd}
              defaultValue={endDate}
              className="h-11 rounded-(--radius-sm) border border-line bg-surface-raised px-(--space-3) text-sm text-ink"
            />
          </div>
          <div>
            <label className="block text-[12px] font-semibold text-ink-muted mb-1">الحلقة</label>
            <select
              name="circle"
              defaultValue={selectedCircle}
              className="h-11 rounded-(--radius-sm) border border-line bg-surface-raised px-(--space-3) text-sm text-ink"
            >
              <option value="">كل الحلقات</option>
              {circles.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[12px] font-semibold text-ink-muted mb-1">المجموعة</label>
            <select
              name="group"
              defaultValue={selectedGroup}
              className="h-11 rounded-(--radius-sm) border border-line bg-surface-raised px-(--space-3) text-sm text-ink"
            >
              <option value="">كل المجموعات</option>
              {groups.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[12px] font-semibold text-ink-muted mb-1">الترتيب</label>
            <select
              name="sort"
              defaultValue={sort}
              className="h-11 rounded-(--radius-sm) border border-line bg-surface-raised px-(--space-3) text-sm text-ink"
            >
              {SORT_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </div>
          <Button type="submit" variant="secondary" className="self-end">
            تطبيق
          </Button>
        </form>
      </div>

      {/* رأس التقرير القابل للطباعة */}
      <div className="flex items-center justify-between border-b-2 border-ink pb-(--space-4) mb-(--space-4)">
        <div className="flex h-14 w-14 items-center justify-center rounded-full bg-surface-raised border-2 border-ink shrink-0 overflow-hidden p-1">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo.svg" alt="" className="h-full w-full object-contain" />
        </div>
        <div className="text-center flex-1">
          <p className="text-[20px] font-bold text-brand">{programInfo.program_name}</p>
          <p className="text-[12px] text-ink-muted">{programInfo.mosque_name}</p>
          <p className="text-[15px] font-bold text-ink mt-(--space-2)">تقرير الحضور والنقاط</p>
          <p className="text-[11px] text-ink-muted mt-1">
            {seasonName} · من {fmt(startDate)} إلى {fmt(endDate)} · عدد أيام الدوام: {dayCount}
          </p>
        </div>
        <div className="flex h-14 w-14 items-center justify-center rounded-full bg-surface-raised border-2 border-ink shrink-0 overflow-hidden p-1">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo.svg" alt="" className="h-full w-full object-contain" />
        </div>
      </div>

      <div className="grid grid-cols-3 gap-(--space-2) sm:grid-cols-7 print:grid-cols-7 mb-(--space-5)">
        <StatBox label="مجموع النقاط" value={summary.totalPoints} tone="brand" />
        <StatBox label="نسبة الحضور" value={`${summary.avgAttendance}%`} tone="brand" />
        <StatBox label="غياب" value={summary.absent} tone="danger" />
        <StatBox label="غياب بعذر" value={summary.excused} tone="info" />
        <StatBox label="تأخر" value={summary.late} tone="warning" />
        <StatBox label="حضور" value={summary.present} tone="success" />
        <StatBox label="عدد الطلاب" value={summary.studentCount} tone="neutral" />
      </div>

      {(circleStats.length > 1 || attendanceBuckets.some((b) => b.count > 0)) && (
        <div className="grid md:grid-cols-2 gap-(--space-4) mb-(--space-6)" style={{ breakInside: "avoid" }}>
          {circleStats.length > 1 && <CircleBarChart data={circleStats} />}
          <AttendanceDistributionChart data={attendanceBuckets} />
        </div>
      )}

      <div className="overflow-x-auto print:overflow-visible">
      <table className="w-full min-w-[720px] text-[11px] border-collapse print:min-w-0">
        <thead>
          <tr className="border-b-2 border-ink">
            <th className="p-1.5 text-right font-bold">#</th>
            <th className="p-1.5 text-right font-bold">الاسم</th>
            <th className="p-1.5 text-right font-bold">الحلقة</th>
            <th className="p-1.5 text-right font-bold">المجموعة</th>
            <th className="p-1.5 text-center font-bold">حاضر</th>
            <th className="p-1.5 text-center font-bold">متأخر</th>
            <th className="p-1.5 text-center font-bold">غياب بعذر</th>
            <th className="p-1.5 text-center font-bold">غائب</th>
            <th className="p-1.5 text-center font-bold">نسبة الحضور</th>
            <th className="p-1.5 text-center font-bold">النقاط</th>
            <th className="p-1.5 text-right font-bold">العلامات</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={r.studentId} className="border-b border-line" style={{ breakInside: "avoid" }}>
              <td className="p-1.5 text-ink-muted">{i + 1}</td>
              <td className="p-1.5 font-semibold text-ink">
                {r.fullName} <span className="text-ink-faint font-normal">#{r.code}</span>
              </td>
              <td className="p-1.5 text-ink-muted">{r.circleName ?? "—"}</td>
              <td className="p-1.5 text-ink-muted">{r.groupName ?? "—"}</td>
              <td className="p-1.5 text-center text-success font-semibold">{r.present}</td>
              <td className="p-1.5 text-center text-warning font-semibold">{r.late}</td>
              <td className="p-1.5 text-center text-info font-semibold">{r.excused}</td>
              <td className="p-1.5 text-center text-danger font-semibold">{r.absent}</td>
              <td className="p-1.5 text-center">
                <div className="flex items-center gap-1 justify-center">
                  <div className="h-1.5 w-14 rounded-full bg-surface-sunken overflow-hidden">
                    <div className="h-full bg-brand" style={{ width: `${r.attendanceRate}%` }} />
                  </div>
                  <span className="font-semibold">{r.attendanceRate}%</span>
                </div>
              </td>
              <td className="p-1.5 text-center font-bold text-brand">{r.points}</td>
              <td className="p-1.5 text-ink-muted">{r.flags.join("، ") || "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
      </div>

      {rows.length === 0 && <p className="text-center text-sm text-ink-muted py-(--space-8)">لا يوجد طلاب مطابقون.</p>}
    </main>
  );
}

function StatBox({ label, value, tone }: { label: string; value: string | number; tone: string }) {
  return (
    <div className="rounded-(--radius-sm) border border-line text-center py-(--space-2)">
      <p className="text-[18px] font-bold" style={{ color: tone === "neutral" ? "var(--color-ink)" : `var(--color-${tone})` }}>
        {value}
      </p>
      <p className="text-[10px] text-ink-muted font-semibold">{label}</p>
    </div>
  );
}

const CHART_W = 320;
const CHART_H = 160;
const CHART_PAD = 24;

function CircleBarChart({ data }: { data: CircleStat[] }) {
  const top = data.slice(0, 8);
  const max = Math.max(1, ...top.map((c) => c.avgPoints));
  const barH = (CHART_H - CHART_PAD) / top.length;

  return (
    <div className="rounded-(--radius-sm) border border-line p-(--space-3)">
      <p className="text-[12px] font-bold text-ink mb-(--space-2)">متوسط النقاط حسب الحلقة</p>
      <svg viewBox={`0 0 ${CHART_W} ${CHART_H}`} width="100%" height={CHART_H} role="img" aria-label="متوسط النقاط حسب الحلقة">
        {top.map((c, i) => {
          const w = (c.avgPoints / max) * (CHART_W - 90);
          const y = i * barH + 4;
          return (
            <g key={c.name}>
              <text x={CHART_W - 4} y={y + barH * 0.6} fontSize="9" textAnchor="end" fill="var(--color-ink-muted)">
                {c.name.length > 14 ? c.name.slice(0, 14) + "…" : c.name}
              </text>
              <rect x={4} y={y} width={Math.max(2, w)} height={barH * 0.55} rx={2} fill="var(--color-brand)" />
              <text x={w + 8} y={y + barH * 0.4} fontSize="9" fill="var(--color-ink)">
                {c.avgPoints}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

function AttendanceDistributionChart({ data }: { data: AttendanceBucket[] }) {
  const max = Math.max(1, ...data.map((b) => b.count));
  const barW = (CHART_W - CHART_PAD) / data.length;

  return (
    <div className="rounded-(--radius-sm) border border-line p-(--space-3)">
      <p className="text-[12px] font-bold text-ink mb-(--space-2)">توزيع نسب الحضور بين الطلاب</p>
      <svg viewBox={`0 0 ${CHART_W} ${CHART_H}`} width="100%" height={CHART_H} role="img" aria-label="توزيع نسب الحضور">
        {data.map((b, i) => {
          const h = (b.count / max) * (CHART_H - 40);
          const x = i * barW + 10;
          return (
            <g key={b.label}>
              <rect x={x} y={CHART_H - 24 - h} width={barW - 16} height={Math.max(1, h)} rx={2} fill="var(--color-accent-solid)" />
              <text x={x + (barW - 16) / 2} y={CHART_H - 26 - h} fontSize="9" textAnchor="middle" fill="var(--color-ink)">
                {b.count}
              </text>
              <text x={x + (barW - 16) / 2} y={CHART_H - 8} fontSize="9" textAnchor="middle" fill="var(--color-ink-muted)">
                {b.label}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
