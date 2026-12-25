import { isTrial } from "@/lib/trial";

/** يظهر في رابط التجربة فقط */
export function TrialStrip() {
  if (!isTrial()) return null;
  return (
    <p className="print:hidden px-4 pb-1.5 text-center text-[13px] font-bold" style={{ background: "var(--gold)", color: "var(--deep)", paddingTop: "calc(6px + env(safe-area-inset-top))" }}>
      نسخة تجربة: النقاط أمثلة، وبيانات الطلاب لا تتغير، ولا تصل للأهل أي رسالة
    </p>
  );
}
