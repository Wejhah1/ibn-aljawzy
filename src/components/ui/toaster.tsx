"use client";

import { Toaster as SonnerToaster } from "sonner";

// إشعارات قصيرة (حفظ/خطأ/تراجع). في الجوال تظهر أعلى الشاشة تحت الشريط العلوي
// حتى لا تغطي أزرار التسجيل والشريط السفلي التي يضغطها المشرف بإبهامه.
export function Toaster() {
  return (
    <SonnerToaster
      dir="rtl"
      position="top-center"
      offset={{ top: 16 }}
      mobileOffset={{ top: "calc(env(safe-area-inset-top) + 64px)" }}
      duration={3500}
      visibleToasts={2}
      toastOptions={{
        style: {
          fontFamily: "inherit",
          background: "var(--color-ink)",
          color: "var(--color-surface)",
          border: "none",
          borderRadius: "var(--radius-sm)",
          fontWeight: 600,
          fontSize: "14px",
        },
        actionButtonStyle: {
          background: "var(--color-surface)",
          color: "var(--color-ink)",
          fontWeight: 700,
          fontFamily: "inherit",
        },
      }}
    />
  );
}
