import Link from "next/link";
import type { ReactNode } from "react";
import { Art, Icon, Pattern } from "./ui";

const TABS = [
  ["parent", "ولي الأمر", "/portal/login"],
  ["teacher", "المعلم", "/admin/login?as=teacher"],
  ["admin", "الإدارة", "/admin/login"],
] as const;

export function LoginShell({ tab, children }: { tab: "parent" | "teacher" | "admin"; children: ReactNode }) {
  return (
    <main className="id-page min-h-dvh">
      <header className="hd r text-center">
        <Pattern />
        <div className="hb">
          <Link href="/" className="ib" aria-label="رجوع">
            <Icon name="رجوع" size={22} />
          </Link>
        </div>
        <Art k="primary-sage" w={140} alt="مجمع الطرباق القرآني" style={{ marginInline: "auto" }} />
      </header>
      <div className="pad">
        <div className="mx-auto max-w-[480px]">
          <nav className="seg" aria-label="نوع الحساب">
            {TABS.map(([k, t, href]) => (
              <Link
                key={k}
                href={href}
                replace
                aria-current={k === tab ? "page" : undefined}
                className="grid min-h-11 flex-1 place-items-center rounded-full text-[15px] font-medium aria-[current]:bg-white aria-[current]:font-bold"
              >
                {t}
              </Link>
            ))}
          </nav>
          <div className="mt-6">{children}</div>
        </div>
      </div>
    </main>
  );
}
