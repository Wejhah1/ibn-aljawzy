"use client";

import { useMemo, useState } from "react";
import { cardSheets, certificate, circlePlaque, juzCertificate, studentCard, teacherCard, type Board, type CardFace, type CircleRef } from "@/lib/id/boards";
import { circleRef, circleTitle } from "@/lib/id/circles";
import { nStudents } from "@/lib/id/words";
import { Icon, ShamsaSmall } from "@/components/id/ui";
import { Chips, Seg, Sheet } from "@/components/id/controls";
import { BoardActions, BoardView } from "@/components/id/board";
import { StudentPicker, type PickStudent } from "@/components/id/student-picker";

type Student = PickStudent & { photo: string | null };
interface Circle {
  id: string;
  teacher: string | null;
  ref: CircleRef;
}
const JUZ = ["الأول", "الثاني", "الثالث", "الرابع", "الخامس", "السادس", "السابع", "الثامن", "التاسع", "العاشر", "الحادي عشر", "الثاني عشر", "الثالث عشر", "الرابع عشر", "الخامس عشر", "السادس عشر", "السابع عشر", "الثامن عشر", "التاسع عشر", "العشرين", "الحادي والعشرين", "الثاني والعشرين", "الثالث والعشرين", "الرابع والعشرين", "الخامس والعشرين", "السادس والعشرين", "السابع والعشرين", "الثامن والعشرين", "التاسع والعشرين", "الثلاثين"];

export function PrintingClient({
  students,
  circles,
  phone,
  season,
  date,
  initialStudent,
  initialCircle,
  initialTab,
}: {
  students: Student[];
  circles: Circle[];
  phone: string;
  season: string;
  date: string;
  initialStudent: string | null;
  initialCircle: string | null;
  initialTab: 0 | 1 | 2;
}) {
  const [tab, setTab] = useState<0 | 1 | 2>(initialTab);
  const [full, setFull] = useState(false);
  const [pick, setPick] = useState(false);
  // الشهادات
  const [kind, setKind] = useState<0 | 1 | 2>(initialStudent && initialTab === 0 ? 2 : 0);
  const [who, setWho] = useState(students.some((s) => s.id === initialStudent) ? initialStudent! : (students[0]?.id ?? ""));
  const [juz, setJuz] = useState(29);
  const [grade, setGrade] = useState("ممتاز");
  const [words, setWords] = useState("على جهده وحسن خلقه في حلقات القرآن.\nنسأل الله أن يبارك فيه وينفع به.");
  // البطاقات
  const [face, setFace] = useState<CardFace | "teacher">("plain");
  const [circle, setCircle] = useState(initialCircle ?? circles[0]?.id ?? "");
  const [only, setOnly] = useState(initialTab === 1 && !!initialStudent);

  const student = students.find((s) => s.id === who);
  const ref = circleRef(student?.circle);
  const boards = useMemo<Board[]>(() => {
    if (tab === 2) return circles.filter((c) => circle === "all" || c.id === circle).map((c) => circlePlaque(c.ref));
    if (tab === 1) {
      if (only && student && face !== "teacher") {
        const data = { name: student.name, no: student.code, circle: ref, photoUrl: student.photo };
        return face === "back" ? cardSheets([data], "back", phone) : [studentCard(data, face === "photo")];
      }
      const mine = circles.filter((c) => circle === "all" || c.id === circle);
      if (face === "teacher") return mine.filter((c) => c.teacher).map((c) => teacherCard(c.teacher!, c.ref));
      return mine.flatMap((c) =>
        cardSheets(
          students.filter((s) => s.circleId === c.id).map((s) => ({ name: s.name, no: s.code, circle: c.ref, photoUrl: s.photo })),
          face,
          phone
        )
      );
    }
    if (!student) return [];
    if (kind === 0) return [juzCertificate({ name: student.name, circle: ref.name, juz: JUZ[juz], grade })];
    if (kind === 1)
      return [certificate({ title: "شهادة ختم القرآن الكريم", intro: "يشهد مجمع الطرباق القرآني بأن الطالب", name: student.name, body: `من ${circleTitle(ref.name)}، قد أتمّ حفظ القرآن الكريم كاملًا بتقدير ${grade}.\nجعله الله من أهل القرآن الذين هم أهل الله وخاصته.`, date })];
    return [certificate({ title: "شهادة شكر وتقدير", intro: "يتقدم مجمع الطرباق القرآني بالشكر والتقدير للطالب", name: student.name, body: words, date })];
  }, [tab, circles, circle, only, student, ref, face, phone, students, kind, juz, grade, words, date]);

  const name = tab === 0 ? `شهادة ${student?.name ?? ""}` : tab === 1 ? (only ? `بطاقة ${student?.name ?? ""}` : "بطاقات") : "لوحة الحلقة";
  const circleChips = [
    ...circles.map(
      (c) =>
        [
          c.id,
          <span key="x" className="flex items-center gap-1.5">
            <ShamsaSmall i={c.ref.i} w={22} tone={c.id === circle ? "w" : "c"} />
            {c.ref.short}
          </span>,
        ] as const
    ),
    ["all", "كل الحلقات"] as const,
  ];
  const whoButton = (
    <div>
      <b>لمن؟</b>
      <button type="button" className="tile mt-2 w-full" onClick={() => setPick(true)}>
        <ShamsaSmall i={ref.i} w={32} />
        <span className="flex-1">
          {student?.name ?? "اختر الطالب"}
          <small>{circleTitle(ref.short)}</small>
        </span>
        <span className="lnk">غيّره</span>
      </button>
    </div>
  );
  const option = <T,>(items: readonly (readonly [T, string])[], value: T, set: (v: T) => void) => (
    <div className="tiles mt-2">
      {items.map(([k, t]) => (
        <button key={t} type="button" className="tile" aria-pressed={k === value} onClick={() => set(k)} style={{ minHeight: 58, ...(k === value ? { background: "var(--c)", color: "#fff" } : {}) }}>
          <span>{t}</span>
        </button>
      ))}
    </div>
  );

  return (
    <main className="pad">
      <Seg items={[[0, "الشهادات"], [1, "البطاقات"], [2, "لوحات الحلقات"]] as const} value={tab} onChange={setTab} label="القسم" />
      <div className="two mt-[18px]">
        <div className="min-w-0">
          {boards[0] ? (
            <button type="button" className="shw w-full" onClick={() => setFull(true)}>
              <BoardView board={boards[0]} />
              <span className="flex justify-center gap-2">
                <Icon name="تكبير" size={20} />
                {boards.length > 1 ? `${tab === 1 && face !== "teacher" ? "أول ورقة من" : "الأولى من"} ${boards.length}، اضغط لتراها كاملة` : "اضغط الورقة لتراها كاملة"}
              </span>
            </button>
          ) : (
            <p className="wcard text-center">{tab === 1 && face === "teacher" ? "أضف اسم المعلم في صفحة الحلقات أولًا." : "لا يوجد طلاب بعد."}</p>
          )}
        </div>
        <div className="grid grid-cols-[minmax(0,1fr)] content-start gap-5">
          {tab === 0 && (
            <>
              <div>
                <b>أي شهادة؟</b>
                {option([[0, "إتمام جزء"], [1, "ختم القرآن"], [2, "شكر وتقدير"]] as const, kind, setKind)}
              </div>
              {whoButton}
              {kind === 0 && (
                <label className="fld">
                  الجزء
                  <select className="inp" value={juz} onChange={(e) => setJuz(+e.target.value)}>
                    {JUZ.map((t, k) => (
                      <option key={t} value={k}>
                        الجزء {t}
                        {k === 29 ? " (عمّ)" : k === 28 ? " (تبارك)" : ""}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              {kind < 2 ? (
                <div>
                  <b>التقدير</b>
                  <div className="mt-1.5">
                    <Chips items={["ممتاز", "جيد جدًا", "جيد"].map((t) => [t, t] as const)} value={grade} onChange={setGrade} />
                  </div>
                </div>
              ) : (
                <label className="fld">
                  نص الشهادة
                  <textarea className="inp" rows={4} maxLength={260} value={words} onChange={(e) => setWords(e.target.value)} />
                </label>
              )}
            </>
          )}
          {tab === 1 && (
            <>
              <div>
                <b>أي بطاقة؟</b>
                {option([["plain", "الوجه بدون صورة"], ["photo", "الوجه بالصورة"], ["back", "الظهر"], ["teacher", "بطاقات المعلمين"]] as const, face, (v) => { setFace(v); if (v === "teacher") setOnly(false); })}
              </div>
              {face !== "teacher" && (
                <Seg items={[["n", "حلقة كاملة"], ["y", "طالب واحد"]] as const} value={only ? "y" : "n"} onChange={(v) => setOnly(v === "y")} label="لمن" />
              )}
              {only ? (
                whoButton
              ) : (
                <div>
                  <b>أي حلقة؟</b>
                  <div className="mt-1.5">
                    <Chips items={circleChips} value={circle} onChange={setCircle} />
                  </div>
                  {face !== "teacher" && (
                    <p className="mt-2 text-[15px]" style={{ color: "var(--soft)" }}>
                      {nStudents(students.filter((s) => circle === "all" || s.circleId === circle).length)}، ثماني بطاقات في كل ورقة. الباركود هو رقم الطالب نفسه.
                    </p>
                  )}
                </div>
              )}
              {face === "back" && !phone && <p className="note">أضف جوال المجمع في الإعدادات ليظهر على ظهر البطاقة.</p>}
            </>
          )}
          {tab === 2 && (
            <div>
              <b>أي حلقة؟</b>
              <div className="mt-1.5">
                <Chips items={circleChips} value={circle} onChange={setCircle} />
              </div>
              <p className="mt-2 text-[15px]" style={{ color: "var(--soft)" }}>
                لوحة لمكان كل حلقة في المسجد، بلونها وشمستها{season ? `، ${season}` : ""}.
              </p>
            </div>
          )}
          <BoardActions boards={boards} name={name} />
        </div>
      </div>
      {full && (
        <Sheet label={name} onClose={() => setFull(false)} maxWidth="1100px">
          <div className="grid gap-4">
            {boards.slice(0, 12).map((b, k) => (
              <BoardView key={k} board={b} className="rounded-lg shadow-[0_0_0_1px_var(--line)]" />
            ))}
            {boards.length > 12 && <p className="text-center">وبعدها {boards.length - 12} أخرى تُطبع معها.</p>}
          </div>
          <button type="button" className="btn w mt-4" onClick={() => setFull(false)}>
            رجوع
          </button>
        </Sheet>
      )}
      {pick && (
        <Sheet label="اختر الطالب" onClose={() => setPick(false)}>
          <StudentPicker
            students={students}
            selected={new Set([who])}
            onWhite
            onToggle={(id) => {
              setWho(id);
              setPick(false);
            }}
          />
        </Sheet>
      )}
    </main>
  );
}
