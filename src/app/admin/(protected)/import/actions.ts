"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/types";
import { arabicKey, cleanText, splitFullName } from "@/lib/text";
import {
  ID_TYPE_LABELS,
  circleKey,
  normalizeStudentRow,
  studentDedupeKey,
  type FieldKey,
  type IdType,
  type ImportMode,
  type NormalizedStudent,
  type RawStudentRow,
} from "@/lib/student-import";

type DB = SupabaseClient<Database>;
type StudentUpdate = Database["public"]["Tables"]["students"]["Update"];
type StudentInsert = Database["public"]["Tables"]["students"]["Insert"];

export interface RowOutcome {
  row: number;
  name: string;
  message: string;
}

export interface ChunkResult {
  created: number;
  updated: number;
  circlesCreated: string[];
  groupsCreated: string[];
  /** صفوف لم تُستورد لأنها موجودة مسبقاً (أو لا تحتاج تغييراً) */
  skipped: RowOutcome[];
  errors: RowOutcome[];
  /** الأكواد المولّدة للطلاب الجدد */
  createdCodes: { row: number; code: string; name: string }[];
}

const MAX_CHUNK = 60;
const COLOR_TOKENS = Array.from({ length: 12 }, (_, i) => `group-${i + 1}`);

// ---------------------------------------------------------------------------
// الحلقات والمجموعات: مطابقة مرنة بالاسم وإنشاء الناقص دفعة واحدة
// ---------------------------------------------------------------------------

async function resolveCircles(supabase: DB, names: string[], seasonId: string | null, created: string[]) {
  const map = new Map<string, string>();
  if (names.length === 0) return map;

  let query = supabase.from("circles").select("id, name");
  query = seasonId ? query.eq("season_id", seasonId) : query.is("season_id", null);
  const { data: existing, error } = await query;
  if (error) throw new Error("تعذّر تحميل الحلقات: " + error.message);
  for (const c of existing ?? []) {
    const k = circleKey(c.name);
    if (!map.has(k)) map.set(k, c.id);
  }

  const missing = new Map<string, string>();
  for (const name of names) {
    const k = circleKey(name);
    if (!map.has(k) && !missing.has(k)) missing.set(k, name);
  }
  if (missing.size > 0) {
    const offset = existing?.length ?? 0;
    const rows = [...missing.values()].map((name, i) => ({
      name,
      season_id: seasonId,
      color_token: COLOR_TOKENS[(offset + i) % COLOR_TOKENS.length],
    }));
    const { data: inserted, error: insertError } = await supabase.from("circles").insert(rows).select("id, name");
    if (insertError) throw new Error("تعذّر إنشاء الحلقات: " + insertError.message);
    for (const c of inserted ?? []) {
      map.set(circleKey(c.name), c.id);
      created.push(c.name);
    }
  }
  return map;
}

async function resolveGroups(supabase: DB, names: string[], created: string[]) {
  const map = new Map<string, string>();
  if (names.length === 0) return map;

  const { data: existing, error } = await supabase.from("groups").select("id, name");
  if (error) throw new Error("تعذّر تحميل المجموعات: " + error.message);
  for (const g of existing ?? []) {
    const k = arabicKey(g.name);
    if (!map.has(k)) map.set(k, g.id);
  }

  const missing = new Map<string, string>();
  for (const name of names) {
    const k = arabicKey(name);
    if (!map.has(k) && !missing.has(k)) missing.set(k, name);
  }
  if (missing.size > 0) {
    const offset = existing?.length ?? 0;
    const rows = [...missing.values()].map((name, i) => ({
      name,
      color_token: COLOR_TOKENS[(offset + i) % COLOR_TOKENS.length],
    }));
    const { data: inserted, error: insertError } = await supabase.from("groups").insert(rows).select("id, name");
    if (insertError) throw new Error("تعذّر إنشاء المجموعات: " + insertError.message);
    for (const g of inserted ?? []) {
      map.set(arabicKey(g.name), g.id);
      created.push(g.name);
    }
  }
  return map;
}

function studentInsertFields(d: NormalizedStudent): Omit<StudentInsert, "code"> {
  return {
    full_name: d.full_name,
    first_name: d.first_name,
    father_name: d.father_name,
    family_name: d.family_name,
    guardian_phone: d.guardian_phone,
    guardian_name: d.guardian_name,
    guardian_relation: d.guardian_relation,
    birth_date: d.birth_date,
    national_id: d.national_id,
    id_type: d.id_type,
    nationality: d.nationality,
    personal_number: d.personal_number,
    address: d.address,
    notes: d.notes,
  };
}

// ---------------------------------------------------------------------------
// الاستيراد (دفعة من الصفوف — العميل يقسّم الملف ويعرض التقدم)
// ---------------------------------------------------------------------------

export async function importStudentsChunkAction(
  rawRows: RawStudentRow[],
  seasonId: string | null,
  mode: ImportMode,
  fields: FieldKey[]
): Promise<ChunkResult> {
  const result: ChunkResult = {
    created: 0,
    updated: 0,
    circlesCreated: [],
    groupsCreated: [],
    skipped: [],
    errors: [],
    createdCodes: [],
  };
  if (!Array.isArray(rawRows) || rawRows.length === 0) return result;
  if (rawRows.length > MAX_CHUNK) throw new Error("دفعة أكبر من المسموح");

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("انتهت الجلسة — سجّل الدخول مجدداً");

  // لا نثق بما أرسله المتصفح: نعيد التنظيف والتحقق على الخادم
  const rows = rawRows.map((r) => normalizeStudentRow(r, { mode }));
  const valid = rows.filter((r) => {
    const err = r.issues.find((i) => i.level === "error");
    if (err) result.errors.push({ row: r.sourceRow, name: r.data.full_name, message: err.message });
    return !err;
  });
  if (valid.length === 0) return result;

  const fieldSet = new Set(fields);

  try {
    const circleMap = await resolveCircles(
      supabase,
      seasonId ? valid.map((r) => r.data.circle_name).filter((n): n is string => !!n) : [],
      seasonId,
      result.circlesCreated
    );
    const groupMap = await resolveGroups(
      supabase,
      seasonId ? valid.map((r) => r.data.group_name).filter((n): n is string => !!n) : [],
      result.groupsCreated
    );
    const circleIdOf = (name: string | null) => (name ? circleMap.get(circleKey(name)) ?? null : null);
    const groupIdOf = (name: string | null) => (name ? groupMap.get(arabicKey(name)) ?? null : null);

    if (mode === "new") {
      await importNew(supabase, valid, seasonId, circleIdOf, groupIdOf, result);
    } else {
      await importUpdate(supabase, valid, seasonId, fieldSet, circleIdOf, groupIdOf, result);
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : "خطأ غير معروف";
    for (const r of valid) result.errors.push({ row: r.sourceRow, name: r.data.full_name, message });
  }

  return result;
}

type Resolver = (name: string | null) => string | null;
type ValidRow = ReturnType<typeof normalizeStudentRow>;

async function importNew(
  supabase: DB,
  rows: ValidRow[],
  seasonId: string | null,
  circleIdOf: Resolver,
  groupIdOf: Resolver,
  result: ChunkResult
) {
  // الطلاب الموجودون: لمنع التكرار عند إعادة رفع نفس الملف، ولمعرفة الأكواد المستخدمة
  const { data: existing, error } = await supabase.from("students").select("code, full_name, guardian_phone");
  if (error) throw new Error("تعذّر تحميل الطلاب الحاليين: " + error.message);

  const existingByKey = new Map<string, string>();
  const usedCodes = new Set<string>();
  for (const s of existing ?? []) {
    usedCodes.add(s.code);
    existingByKey.set(studentDedupeKey(s.full_name, s.guardian_phone), s.code);
  }

  const toInsert: { row: ValidRow; code: string }[] = [];
  const seenInChunk = new Set<string>();
  let nextCode = 0;
  const takeCode = () => {
    while (nextCode <= 999 && usedCodes.has(String(nextCode).padStart(3, "0"))) nextCode++;
    if (nextCode > 999) return null;
    const code = String(nextCode).padStart(3, "0");
    usedCodes.add(code);
    return code;
  };

  for (const r of rows) {
    const key = studentDedupeKey(r.data.full_name, r.data.guardian_phone);
    const existingCode = existingByKey.get(key);
    if (existingCode) {
      result.skipped.push({ row: r.sourceRow, name: r.data.full_name, message: `مسجّل مسبقاً بالكود ${existingCode}` });
      continue;
    }
    if (seenInChunk.has(key)) {
      result.skipped.push({ row: r.sourceRow, name: r.data.full_name, message: "مكرر في الملف" });
      continue;
    }
    seenInChunk.add(key);
    const code = takeCode();
    if (!code) {
      result.errors.push({ row: r.sourceRow, name: r.data.full_name, message: "نفدت الأكواد المتاحة (000–999)" });
      continue;
    }
    toInsert.push({ row: r, code });
  }
  if (toInsert.length === 0) return;

  const payload = toInsert.map(({ row, code }) => ({ code, ...studentInsertFields(row.data) }));
  let inserted: { id: string; code: string }[] = [];
  const { data, error: insertError } = await supabase.from("students").insert(payload).select("id, code");

  if (!insertError && data) {
    inserted = data;
  } else {
    // فشل الإدخال الجماعي (مثلاً تعارض كود مع مستخدم آخر): نُدخل صفاً صفاً لنحدد الصف المسبب
    for (const item of toInsert) {
      let code = item.code;
      for (let attempt = 0; attempt < 3; attempt++) {
        const { data: one, error: oneError } = await supabase
          .from("students")
          .insert({ code, ...studentInsertFields(item.row.data) })
          .select("id, code")
          .single();
        if (!oneError && one) {
          inserted.push(one);
          item.code = one.code;
          break;
        }
        if (oneError?.code === "23505") {
          const { data: fresh } = await supabase.rpc("next_student_code");
          if (fresh) {
            code = fresh;
            continue;
          }
        }
        result.errors.push({
          row: item.row.sourceRow,
          name: item.row.data.full_name,
          message: "تعذّر الحفظ: " + (oneError?.message ?? "خطأ غير معروف"),
        });
        break;
      }
    }
  }

  const idByCode = new Map(inserted.map((s) => [s.code, s.id]));
  const enrollments: Database["public"]["Tables"]["student_season_enrollments"]["Insert"][] = [];
  for (const item of toInsert) {
    const id = idByCode.get(item.code);
    if (!id) continue;
    result.created++;
    result.createdCodes.push({ row: item.row.sourceRow, code: item.code, name: item.row.data.full_name });
    if (seasonId) {
      enrollments.push({
        student_id: id,
        season_id: seasonId,
        circle_id: circleIdOf(item.row.data.circle_name),
        group_id: groupIdOf(item.row.data.group_name),
      });
    }
  }
  if (enrollments.length > 0) {
    const { error: enrollError } = await supabase.from("student_season_enrollments").insert(enrollments);
    if (enrollError) throw new Error("تم حفظ الطلاب لكن تعذّر تسجيلهم في الحلقات: " + enrollError.message);
  }
}

async function importUpdate(
  supabase: DB,
  rows: ValidRow[],
  seasonId: string | null,
  fields: Set<FieldKey>,
  circleIdOf: Resolver,
  groupIdOf: Resolver,
  result: ChunkResult
) {
  const codes = [...new Set(rows.map((r) => r.data.code!))];
  const { data: students, error } = await supabase.from("students").select("id, code").in("code", codes);
  if (error) throw new Error("تعذّر تحميل الطلاب: " + error.message);
  const idByCode = new Map((students ?? []).map((s) => [s.code, s.id]));

  const enrollmentByStudent = new Map<string, string>();
  if (seasonId && idByCode.size > 0) {
    const { data: enrollments } = await supabase
      .from("student_season_enrollments")
      .select("id, student_id")
      .eq("season_id", seasonId)
      .in("student_id", [...idByCode.values()]);
    for (const e of enrollments ?? []) enrollmentByStudent.set(e.student_id, e.id);
  }

  const has = (k: FieldKey) => fields.has(k);
  const hasNameParts = has("first_name") || has("father_name") || has("family_name");

  await Promise.all(
    rows.map(async (r) => {
      const d = r.data;
      const id = idByCode.get(d.code!);
      if (!id) {
        result.errors.push({ row: r.sourceRow, name: d.full_name || `كود ${d.code}`, message: `لا يوجد طالب بالكود ${d.code}` });
        return;
      }

      // نحدّث فقط الأعمدة الموجودة في الملف — العمود الغائب لا يُمسح
      const update: StudentUpdate = {};
      if ((hasNameParts || has("full_name")) && d.full_name) {
        update.full_name = d.full_name;
        if (hasNameParts) {
          update.first_name = d.first_name;
          update.father_name = d.father_name;
          update.family_name = d.family_name;
        }
      }
      if (has("guardian_phone") && d.guardian_phone) update.guardian_phone = d.guardian_phone;
      if (has("national_id")) {
        update.national_id = d.national_id;
        update.id_type = d.id_type;
      } else if (has("id_type")) {
        update.id_type = d.id_type;
      }
      if (has("birth_date")) update.birth_date = d.birth_date;
      if (has("nationality")) update.nationality = d.nationality;
      if (has("guardian_name")) update.guardian_name = d.guardian_name;
      if (has("guardian_relation")) update.guardian_relation = d.guardian_relation;
      if (has("personal_number")) update.personal_number = d.personal_number;
      if (has("address")) update.address = d.address;
      if (has("notes")) update.notes = d.notes;

      if (Object.keys(update).length > 0) {
        const { error: updateError } = await supabase.from("students").update(update).eq("id", id);
        if (updateError) {
          result.errors.push({ row: r.sourceRow, name: d.full_name, message: "تعذّر التحديث: " + updateError.message });
          return;
        }
      }

      // الحلقة/المجموعة: الخانة الفارغة لا تغيّر التسجيل الحالي
      const circleId = circleIdOf(d.circle_name);
      const groupId = groupIdOf(d.group_name);
      if (seasonId && (circleId || groupId)) {
        const patch: { circle_id?: string; group_id?: string } = {};
        if (circleId) patch.circle_id = circleId;
        if (groupId) patch.group_id = groupId;
        const enrollmentId = enrollmentByStudent.get(id);
        const { error: enrollError } = enrollmentId
          ? await supabase.from("student_season_enrollments").update(patch).eq("id", enrollmentId)
          : await supabase.from("student_season_enrollments").insert({ student_id: id, season_id: seasonId, ...patch });
        if (enrollError) {
          result.errors.push({ row: r.sourceRow, name: d.full_name, message: "حُدّثت البيانات لكن تعذّر تغيير الحلقة" });
          return;
        }
      }
      result.updated++;
    })
  );
}

/** سجل تدقيق واحد للعملية كاملة + تحديث الصفحات المتأثرة */
export async function finishImportAction(summary: {
  mode: ImportMode;
  fileName: string;
  created: number;
  updated: number;
  skipped: number;
  errors: number;
}) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return;
  await supabase.from("audit_log").insert({
    actor_id: user.id,
    action: "students.import",
    entity_type: "student",
    metadata: summary,
  });
  revalidatePath("/admin/students");
  revalidatePath("/admin/circles");
  revalidatePath("/admin");
}

// ---------------------------------------------------------------------------
// قالب التحديث: بيانات الطلاب الحاليين بنفس أعمدة نموذج التسجيل
// ---------------------------------------------------------------------------

export interface UpdateTemplateStudent {
  code: string;
  first_name: string;
  father_name: string;
  family_name: string;
  nationality: string;
  id_type: string;
  national_id: string;
  guardian_phone: string;
  birth_date: string;
  circle_name: string;
  group_name: string;
  guardian_name: string;
  guardian_relation: string;
  personal_number: string;
  address: string;
  notes: string;
}

export async function getStudentsForUpdateTemplateAction(seasonId: string | null): Promise<UpdateTemplateStudent[]> {
  const supabase = await createClient();
  const { data: students } = await supabase
    .from("students")
    .select(
      "id, code, full_name, first_name, father_name, family_name, guardian_phone, guardian_name, guardian_relation, birth_date, id_type, national_id, nationality, personal_number, address, notes"
    )
    .order("code");

  const enrollByStudent = new Map<string, { circle: string; group: string }>();
  if (seasonId) {
    const { data: enrollments } = await supabase
      .from("student_season_enrollments")
      .select("student_id, circles(name), groups(name)")
      .eq("season_id", seasonId);
    for (const e of enrollments ?? []) {
      const c = Array.isArray(e.circles) ? e.circles[0] : e.circles;
      const g = Array.isArray(e.groups) ? e.groups[0] : e.groups;
      enrollByStudent.set(e.student_id, { circle: c?.name ?? "", group: g?.name ?? "" });
    }
  }

  return (students ?? []).map((s) => {
    // طلاب قدامى بلا أجزاء: نقسّم الاسم الكامل تقسيماً ذكياً
    const parts =
      s.first_name || s.family_name
        ? { first: s.first_name ?? "", father: s.father_name ?? "", family: s.family_name ?? "" }
        : splitFullName(s.full_name);
    return {
      code: s.code,
      first_name: parts.first,
      father_name: parts.father,
      family_name: parts.family,
      nationality: s.nationality ?? "",
      id_type: s.national_id ? ID_TYPE_LABELS[s.id_type as IdType] ?? "" : "",
      national_id: s.national_id ?? "",
      guardian_phone: s.guardian_phone ?? "",
      birth_date: s.birth_date ?? "",
      circle_name: enrollByStudent.get(s.id)?.circle ?? "",
      group_name: enrollByStudent.get(s.id)?.group ?? "",
      guardian_name: s.guardian_name ?? "",
      guardian_relation: s.guardian_relation ?? "",
      personal_number: s.personal_number ?? "",
      address: s.address ?? "",
      notes: cleanText(s.notes),
    };
  });
}
