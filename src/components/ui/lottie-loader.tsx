import { Art } from "@/components/id/ui";

/** مؤشر انتظار: شمسة الهوية تدور */
export function LottieLoader({ size = 96, label }: { size?: number; label?: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2" role="status" aria-live="polite">
      <Art k="SHg" w={Math.round(size * 0.7)} className="animate-spin [animation-duration:2.4s]" />
      {label && <span className="text-sm font-semibold text-ink-muted">{label}</span>}
    </div>
  );
}
