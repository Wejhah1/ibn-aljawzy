"use client";

import { useActionState, useState } from "react";
import { circleStyle, sortCircles, isMorning } from "@/lib/id/circles";
import { Input, Label, Select, Textarea } from "@/components/ui/input";
import { StudentIdFields, StudentNameFields, convertDigitsOnInput } from "@/components/students/student-identity-fields";
import { createStudentAction, type FormState } from "../actions";

interface Named {
  id: string;
  name: string;
}

/** ما لا بد منه أولًا، والباقي مطوي */
export function NewStudentForm({ currentSeason, circles, groups }: { currentSeason: Named | null; circles: Named[]; groups: Named[] }) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(createStudentAction, null);
  const [circle, setCircle] = useState("");
  const morning = isMorning(circles.find((c) => c.id === circle)?.name);
  return (
    <form action={formAction} className="grid grid-cols-[minmax(0,1fr)] gap-3.5">
      <div className="wcard space-y-(--space-4)">
        <StudentNameFields autoFocus />
        <div>
          <Label htmlFor="guardian_phone">جوال ولي الأمر</Label>
          <Input id="guardian_phone" name="guardian_phone" required={!morning} dir="ltr" inputMode="tel" placeholder="05xxxxxxxx" onInput={convertDigitsOnInput} />
          <p className="mt-1 text-[13px]" style={{ color: "var(--soft)" }}>
            {morning ? "اختياري في الحلقة الصباحية. إن كتبته دخل والده إلى البوابة، وهي بالعربية والإنجليزية." : "به يدخل والده إلى البوابة."}
          </p>
        </div>
        {currentSeason && (
          <div>
            <input type="hidden" name="season_id" value={currentSeason.id} />
            <Label htmlFor="circle_id">الحلقة</Label>
            <Select id="circle_id" name="circle_id" value={circle} onChange={(e) => setCircle(e.target.value)}>
              <option value="">بلا حلقة الآن</option>
              {sortCircles(circles).map((c) => (
                <option key={c.id} value={c.id}>
                  {circleStyle(c.name).short}
                </option>
              ))}
            </Select>
          </div>
        )}
      </div>
      <details className="wcard">
        <summary className="flex min-h-11 cursor-pointer items-center justify-between font-bold">
          بيانات أخرى <span className="pill">اختياري</span>
        </summary>
        <div className="mt-3 space-y-(--space-4)">
          <div className="grid gap-(--space-3) sm:grid-cols-2">
            <div>
              <Label htmlFor="guardian_name">اسم ولي الأمر</Label>
              <Input id="guardian_name" name="guardian_name" />
            </div>
            <div>
              <Label htmlFor="guardian_relation">صلة القرابة</Label>
              <Input id="guardian_relation" name="guardian_relation" placeholder="الأب، الأم" />
            </div>
          </div>
          {currentSeason && groups.length > 0 && (
            <div>
              <Label htmlFor="group_id">المجموعة</Label>
              <Select id="group_id" name="group_id">
                <option value="">بلا مجموعة</option>
                {groups.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </Select>
            </div>
          )}
          <StudentIdFields />
          <div>
            <Label htmlFor="personal_number">الرقم الشخصي للطالب</Label>
            <Input id="personal_number" name="personal_number" dir="ltr" onInput={convertDigitsOnInput} />
          </div>
          <div>
            <Label htmlFor="address">العنوان</Label>
            <Input id="address" name="address" />
          </div>
          <div>
            <Label htmlFor="notes">ملاحظات</Label>
            <Textarea id="notes" name="notes" rows={3} />
          </div>
        </div>
      </details>
      {state?.error && (
        <p className="font-bold" role="alert" style={{ color: "var(--red)" }}>
          {state.error}
        </p>
      )}
      <button type="submit" className="btn w" style={{ minHeight: 56 }} disabled={pending}>
        {pending ? "لحظة" : "أضف الطالب"}
      </button>
    </form>
  );
}
