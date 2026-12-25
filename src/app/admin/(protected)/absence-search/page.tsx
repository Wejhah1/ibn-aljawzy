import { createClient } from "@/lib/supabase/server";
import { studentSearchFilter, toEnglishDigits } from "@/lib/text";
import { Go, Icon, Row, Sq, STATUS, type Status } from "@/components/id/ui";
import { hijriFull } from "@/lib/date";
import { nDays } from "@/lib/id/words";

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
      {!q.trim() && !id && <p className="wcard mt-4 text-center">ابحث عن طالب لترى أيام حضوره وغيابه.</p>}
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
