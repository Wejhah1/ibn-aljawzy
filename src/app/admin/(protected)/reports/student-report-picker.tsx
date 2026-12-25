"use client";

import { useRouter } from "next/navigation";
import { StudentPicker, type PickStudent } from "@/components/id/student-picker";

const NONE: ReadonlySet<string> = new Set();

export function StudentReportPicker({ students, season }: { students: PickStudent[]; season?: string }) {
  const router = useRouter();
  return <StudentPicker students={students} selected={NONE} onToggle={(id) => router.push(`/admin/reports/view?scope=student&id=${id}&kind=${season ? `month&season=${season}` : "week"}`)} />;
}
