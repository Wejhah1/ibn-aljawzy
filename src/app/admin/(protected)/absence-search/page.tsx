import { createClient } from "@/lib/supabase/server";
import { studentSearchFilter, toEnglishDigits } from "@/lib/text";
import { Go, Icon, Row, Section, Sq, STATUS, type Status } from "@/components/id/ui";
import { hijriFull } from "@/lib/date";
import { nDays } from "@/lib/id/words";
import { getRoster, getSeason, type RosterStudent } from "@/lib/roster";
import { circleStyle } from "@/lib/id/circles";

export default async function AbsenceSearchPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; id?: string }>;
}) {
  const { q = "", id = "" } = await searchParams;
  const supabase = await createClient();

  let student: { id: string; full_name: string; code: string } | null = null;
  let records: { day_date: string; status: string; season_name: string }[] = [];

  let candidates: { id: string; full_name: string; code: string }[] = [];

  // قبل البحث: من يحتاج متابعة هذا الفصل
  let often: (RosterStudent & { missed: number })[] = [];
  let flagged: RosterStudent[] = [];
  const season = id || q.trim() ? null : await getSeason(supabase);
  if (season) {
    const [roster, { data: absences }, { data: flags }] = await Promise.all([
      getRoster(supabase, season.id),
      supabase.from("attendance_records").select("student_id, program_day_id, status").eq("season_id", season.id).eq("status", "absent"),
      supabase.from("student_flags").select("student_id").eq("is_resolved", false),
    ]);
    const missed = new Map<string, number>();
    for (const a of absences ?? []) missed.set(a.student_id, (missed.get(a.student_id) ?? 0) + 1);
    often = roster.map((s) => ({ ...s, missed: missed.get(s.id) ?? 0 })).filter((s) => s.missed >= 3).sort((a, b) => b.missed - a.missed);
    const open = new Set((flags ?? []).map((f) => f.student_id));
    flagged = roster.filter((s) => open.has(s.id));
  }

  if (id) {
    const { data } = await supabase.from("students").select("id, full_name, code").eq("id", id).maybeSingle();
    student = data ?? null;
  } else if (q.trim()) {
    const safe = toEnglishDigits(q).trim().replace(/[%,()*\\]/g, " ").trim();
    const { data: students } = await supabase
      .from("students")
      .select("id, full_name, code")
      .or(studentSearchFilter(safe) ?? `full_name.ilike.%${safe}%`)
      .order("code")
      .limit(30);
    const found = students ?? [];
    const exactCode = found.find((s) => s.code === (/^\d{1,3}$/.test(safe) ? safe.padStart(3, "0") : safe));
    if (exactCode) student = exactCode;
    else if (found.length === 1) student = found[0];
    else candidates = found;
  }

  if (student) {
    {
      const { data } = await supabase
        .from("attendance_records")
        .select("status, program_days(day_date), seasons(name)")
        .eq("student_id", student.id)
        .order("recorded_at", { ascending: false })
        .limit(200);

      records = (data ?? []).map((r) => {
        const pd = Array.isArray(r.program_days) ? r.program_days[0] : r.program_days;
        const s = Array.isArray(r.seasons) ? r.seasons[0] : r.seasons;
        return { day_date: pd?.day_date ?? "", status: r.status, season_name: s?.name ?? "" };
      });
    }
  }

  const missed = records.filter((r) => r.status === "absent").length;
  return (
    <main className="pad" style={{ maxWidth: 760 }}>
      <form method="get" className="flex gap-2">
        <label className="srch flex-1">
          <Icon name="بحث" size={20} />
          <input type="search" name="q" defaultValue={q} placeholder="ابحث باسم الطالب أو رقمه" enterKeyHint="search" />
        </label>
        <button type="submit" className="btn px-5!" style={{ borderRadius: 18 }}>
          بحث
        </button>
      </form>

      {candidates.length > 1 && (
        <div className="list mt-4">
          {candidates.map((c) => (
            <Row key={c.id} href={`/admin/absence-search?id=${c.id}`} start={<Sq icon="طالب" />} title={c.full_name} sub={`رقم ${c.code}`} end={<Go />} />
          ))}
        </div>
      )}
      {!q.trim() && !id && (
        <div className="mt-6 grid gap-[26px]">
          <Section title="غابوا 3 أيام فأكثر">
            {often.length ? (
              <div className="list">
                {often.map((s) => (
                  <Row key={s.id} href={`/admin/absence-search?id=${s.id}`} start={<Sq icon="غائب" fg="var(--red)" bg="var(--redl)" />} title={s.name} sub={s.circle ? `حلقة ${circleStyle(s.circle).short}` : "بلا حلقة"} end={<b style={{ color: "var(--red)" }}>{nDays(s.missed)}</b>} />
                ))}
              </div>
            ) : (
              <p className="wcard text-center">لم يغب أحد 3 أيام هذا الفصل.</p>
            )}
          </Section>
          {flagged.length > 0 && (
            <Section title="علامات مفتوحة على الطلاب">
              <div className="list">
                {flagged.map((s) => (
                  <Row key={s.id} href={`/admin/students/${s.id}`} start={<Sq icon="علامة" fg="var(--red)" bg="var(--redl)" />} title={s.name} sub="أغلقها من ملفه بعد المتابعة" end={<Go />} />
                ))}
              </div>
            </Section>
          )}
        </div>
      )}
      {(q.trim() || id) && !student && candidates.length === 0 && <p className="wcard mt-4 text-center">لا يوجد طالب مطابق.</p>}

      {student && (
        <>
          <div className="list my-4">
            <Row href={`/admin/students/${student.id}`} start={<Sq icon="طالب" />} title={student.full_name} sub={missed ? `الغياب: ${nDays(missed)}` : "لم يغب"} end={<Go />} />
          </div>
          {records.length === 0 ? (
            <p className="wcard text-center">لا يوجد سجل حضور لهذا الطالب بعد.</p>
          ) : (
            <div className="list">
              {records.map((r, i) => {
                const m = STATUS[r.status as Status] ?? STATUS.present;
                return <Row key={i} start={<Sq icon={m.icon} fg={m.fg} bg={m.bg} />} title={hijriFull(r.day_date)} sub={r.season_name} end={<b style={{ color: m.fg }}>{m.label}</b>} />;
              })}
            </div>
          )}
        </>
      )}
    </main>
  );
}
