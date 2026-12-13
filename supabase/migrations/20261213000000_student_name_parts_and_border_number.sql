-- ============================================================
-- مطابقة بيانات الطالب لنموذج التسجيل (Google Form / Excel):
--   1) الاسم مقسّم: الاسم الأول / الاسم الثاني (الأب) / اسم العائلة
--      (full_name يبقى المصدر الذي تعتمد عليه كل الشاشات، ويُركَّب من الأجزاء عند الحفظ)
--   2) نوع هوية جديد: رقم حدود (للزيارات العائلية — يبدأ بـ 3 أو 4)
--   3) رقم الهوية اختياري (كان nullable أصلاً — لا تغيير)
-- ============================================================

alter table public.students
  add column if not exists first_name text,
  add column if not exists father_name text,
  add column if not exists family_name text;

alter type public.id_document_type add value if not exists 'border_number';
