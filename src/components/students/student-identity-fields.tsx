"use client";

import { useState, type FormEvent } from "react";
import { Input, Label } from "@/components/ui/input";
import { toEnglishDigits, splitFullName } from "@/lib/text";
import { ID_TYPE_LABELS, parseNationalId, type IdType } from "@/lib/student-import";

const ID_TYPES = Object.entries(ID_TYPE_LABELS) as [IdType, string][];

/** يحوّل الأرقام الهندية إلى إنجليزية أثناء الكتابة مع الحفاظ على موضع المؤشر */
export function convertDigitsOnInput(e: FormEvent<HTMLInputElement>) {
  const el = e.currentTarget;
  const converted = toEnglishDigits(el.value);
  if (converted !== el.value) {
    const pos = el.selectionStart;
    el.value = converted;
    if (pos !== null) el.setSelectionRange(pos, pos);
  }
}

export interface StudentIdentityDefaults {
  full_name?: string;
  first_name?: string | null;
  father_name?: string | null;
  family_name?: string | null;
  birth_date?: string | null;
  national_id?: string | null;
  id_type?: string | null;
  nationality?: string | null;
}

interface Props {
  defaults?: StudentIdentityDefaults;
  autoFocus?: boolean;
}

/** الاسم الأول والثاني والعائلة */
export function StudentNameFields({ defaults, autoFocus }: Props) {
  // الطلاب القدامى بلا أجزاء اسم: نقسّم الاسم الكامل كقيمة مبدئية
  const parts =
    defaults?.first_name || defaults?.family_name
      ? { first: defaults.first_name ?? "", father: defaults.father_name ?? "", family: defaults.family_name ?? "" }
      : splitFullName(defaults?.full_name ?? "");
  return (
    <div className="grid sm:grid-cols-3 gap-(--space-3)">
      <div>
        <Label htmlFor="first_name">الاسم الأول</Label>
        <Input id="first_name" name="first_name" required autoFocus={autoFocus} defaultValue={parts.first} />
      </div>
      <div>
        <Label htmlFor="father_name">الاسم الثاني</Label>
        <Input id="father_name" name="father_name" defaultValue={parts.father} />
      </div>
      <div>
        <Label htmlFor="family_name">اسم العائلة</Label>
        <Input id="family_name" name="family_name" defaultValue={parts.family} />
      </div>
    </div>
  );
}

/** الجنسية وتاريخ الميلاد ورقم الهوية (اختياري، ونوعه يُستنتج من الرقم) */
export function StudentIdFields({ defaults }: Props) {
  const [idType, setIdType] = useState<IdType>((defaults?.id_type as IdType) || "iqama");
  const [typeTouched, setTypeTouched] = useState(Boolean(defaults?.national_id));
  return (
    <>
      <div className="grid sm:grid-cols-2 gap-(--space-3)">
        <div>
          <Label htmlFor="nationality">الجنسية</Label>
          <Input id="nationality" name="nationality" defaultValue={defaults?.nationality ?? ""} />
        </div>
        <div>
          <Label htmlFor="birth_date">تاريخ الميلاد</Label>
          <Input id="birth_date" name="birth_date" type="date" defaultValue={defaults?.birth_date ?? ""} />
        </div>
      </div>

      <div>
        <Label htmlFor="national_id">
          رقم الهوية / الإقامة / الجواز <span className="text-ink-faint font-normal">(اختياري)</span>
        </Label>
        <Input
          id="national_id"
          name="national_id"
          dir="ltr"
          inputMode="text"
          defaultValue={defaults?.national_id ?? ""}
          onInput={(e) => {
            convertDigitsOnInput(e);
            if (!typeTouched) {
              const guess = parseNationalId(e.currentTarget.value).type;
              if (guess) setIdType(guess);
            }
          }}
        />
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-(--space-2) mt-(--space-2)">
          {ID_TYPES.map(([value, label]) => (
            <label
              key={value}
              className={`h-10 flex items-center justify-center rounded-(--radius-sm) border text-[13px] font-semibold cursor-pointer transition-colors ${
                idType === value ? "border-brand bg-brand-soft text-brand-hover" : "border-line text-ink-muted"
              }`}
            >
              <input
                type="radio"
                name="id_type"
                value={value}
                checked={idType === value}
                onChange={() => {
                  setIdType(value);
                  setTypeTouched(true);
                }}
                className="sr-only"
              />
              {label}
            </label>
          ))}
        </div>
        <p className="text-[12px] text-ink-faint mt-1">
          النوع يُحدَّد تلقائياً من الرقم: 1 هوية وطنية، 2 إقامة، 3/4 رقم حدود، وجود أحرف = جواز.
        </p>
      </div>
    </>
  );
}

export function StudentIdentityFields(props: Props) {
  return (
    <>
      <StudentNameFields {...props} />
      <StudentIdFields {...props} />
    </>
  );
}
