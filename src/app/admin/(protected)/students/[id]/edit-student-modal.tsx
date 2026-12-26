"use client";

import { useActionState, useEffect } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input, Label, Textarea } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { StudentIdentityFields, convertDigitsOnInput } from "@/components/students/student-identity-fields";
import { updateStudentAction, type FormState } from "../actions";

export interface Student {
  id: string;
  code: string;
  full_name: string;
  first_name: string | null;
  father_name: string | null;
  family_name: string | null;
  birth_date: string | null;
  national_id: string | null;
  id_type: string;
  nationality: string | null;
  personal_number: string | null;
  guardian_name: string | null;
  guardian_phone: string;
  guardian_relation: string | null;
  address: string | null;
  notes: string | null;
  status: "active" | "dropped_out";
}

export function EditStudentModal({ student, onClose }: { student: Student; onClose: () => void }) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(updateStudentAction, null);

  // نغلق النافذة بعد نجاح الحفظ (ليس أثناء العرض — React يمنع تحديث مكوّن أب أثناء رسم ابن)
  useEffect(() => {
    if (!state?.success) return;
    toast.success("حُفظت البيانات");
    onClose();
  }, [state, onClose]);

  return (
    <Modal title="تعديل بيانات الطالب" onClose={onClose} maxWidth="560px">
      <form action={formAction} className="space-y-(--space-4)">
        <input type="hidden" name="id" value={student.id} />
        <StudentIdentityFields defaults={student} />
        <div>
          <Label htmlFor="personal_number">الرقم الشخصي للطالب</Label>
          <Input id="personal_number" name="personal_number" dir="ltr" defaultValue={student.personal_number ?? ""} onInput={convertDigitsOnInput} />
        </div>
        <div className="grid sm:grid-cols-2 gap-(--space-3)">
          <div>
            <Label htmlFor="guardian_name">اسم ولي الأمر</Label>
            <Input id="guardian_name" name="guardian_name" defaultValue={student.guardian_name ?? ""} />
          </div>
          <div>
            <Label htmlFor="guardian_relation">صلة القرابة</Label>
            <Input id="guardian_relation" name="guardian_relation" defaultValue={student.guardian_relation ?? ""} />
          </div>
        </div>
        <div>
          <Label htmlFor="guardian_phone">جوال ولي الأمر</Label>
          <Input
            id="guardian_phone"
            name="guardian_phone"
            required={!!student.guardian_phone}
            dir="ltr"
            inputMode="tel"
            defaultValue={student.guardian_phone}
            onInput={convertDigitsOnInput}
          />
        </div>
        <div>
          <Label htmlFor="address">العنوان</Label>
          <Input id="address" name="address" defaultValue={student.address ?? ""} />
        </div>
        <div>
          <Label htmlFor="notes">ملاحظات</Label>
          <Textarea id="notes" name="notes" rows={3} defaultValue={student.notes ?? ""} />
        </div>
        {state?.error && <p className="text-[13px] font-semibold text-danger">{state.error}</p>}
        <div className="flex justify-end gap-(--space-2) pt-(--space-2)">
          <Button type="button" variant="ghost" onClick={onClose}>
            إلغاء
          </Button>
          <Button type="submit" disabled={pending}>
            {pending ? "جارِ الحفظ..." : "حفظ"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
