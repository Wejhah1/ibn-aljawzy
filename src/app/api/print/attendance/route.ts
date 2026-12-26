import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { renderHtmlToPdf } from "@/lib/pdf/render";
import { daySheets } from "@/lib/id/list-boards";
import { hijriFull } from "@/lib/date";
import { getTasmee } from "@/lib/days";

export async function GET(request: NextRequest) {
  const dayId = request.nextUrl.searchParams.get("dayId");
  const circleId = request.nextUrl.searchParams.get("circleId") ?? "none";
  if (!dayId) return NextResponse.json({ error: "dayId required" }, { status: 400 });

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const { data: day } = await supabase.from("program_days").select("id, day_date, season_id").eq("id", dayId).maybeSingle();
  if (!day) return NextResponse.json({ error: "not found" }, { status: 404 });

  let circleName = "بدون حلقة";
  if (circleId !== "none") {
    const { data: circle } = await supabase.from("circles").select("name").eq("id", circleId).maybeSingle();
    if (!circle) return NextResponse.json({ error: "circle not found" }, { status: 404 });
    circleName = circle.name;
  }

  let enrollQuery = supabase
    .from("student_season_enrollments")
    .select("student_id, students(code, full_name, status)")
    .eq("season_id", day.season_id)
    .eq("status", "active");
  enrollQuery = circleId === "none" ? enrollQuery.is("circle_id", null) : enrollQuery.eq("circle_id", circleId);
  const { data: enrollments } = await enrollQuery;

  const { data: records } = await supabase.from("attendance_records").select("student_id, status").eq("program_day_id", dayId);
  const statusByStudent = new Map((records ?? []).map((r) => [r.student_id, r.status as string]));

  const heard = new Map((await getTasmee(supabase, [{ id: dayId, date: day.day_date }])).map((t) => [t.student, t]));

  const students = (enrollments ?? [])
    .map((e) => {
      const s = Array.isArray(e.students) ? e.students[0] : e.students;
      if (!s || s.status !== "active") return null;
      return { id: e.student_id, code: s.code, name: s.full_name, status: statusByStudent.get(e.student_id) ?? null, h: heard.get(e.student_id)?.h ?? null, m: heard.get(e.student_id)?.m ?? null };
    })
    .filter((s): s is NonNullable<typeof s> => !!s)
    .sort((a, b) => a.name.localeCompare(b.name, "ar"));

  const boards = daySheets({ circle: circleId === "none" ? null : circleName, date: hijriFull(day.day_date), rows: students });
  // الرسوم من الموقع نفسه، فتُقرأ بعنوانه الكامل
  const html = `<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><base href="${request.nextUrl.origin}">
<link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Arabic:wght@400;600;700&display=swap" rel="stylesheet">
<style>*{box-sizing:border-box;margin:0;padding:0}body{font-family:'IBM Plex Sans Arabic',sans-serif}.p{width:794px;height:1122px;overflow:hidden;break-after:page}.p:last-child{break-after:auto}</style></head><body>${boards.map((b) => `<div class="p">${b.html}</div>`).join("")}</body></html>`;

  const pdf = await renderHtmlToPdf(html, { width: "210mm", height: "297mm" });
  const encodedName = encodeURIComponent(`حضور-${circleName}-${day.day_date}.pdf`);
  return new NextResponse(pdf as unknown as BodyInit, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="attendance.pdf"; filename*=UTF-8''${encodedName}`,
    },
  });
}
