import { WaitHead } from "@/components/layout/auto-head";

/** شكل الصفحة قبل وصول بياناتها: رأسها يظهر فورًا */
export default function AdminLoading() {
  return (
    <>
      <WaitHead />
      <main className="pad animate-pulse" aria-busy="true" aria-label="تُحمَّل الصفحة">
        <div className="h-[52px] rounded-[18px] bg-white" />
        <div className="mt-3.5 grid gap-2">
          {Array.from({ length: 7 }, (_, k) => (
            <div key={k} className="h-[70px] rounded-[20px] bg-white" />
          ))}
        </div>
      </main>
    </>
  );
}
