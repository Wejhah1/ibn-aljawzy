import Link from "next/link";
import type { ReactNode } from "react";
import { Art, Icon, Pattern } from "./ui";

const TABS = [
  ["parent", "ولي الأمر", "/portal/login", "Parent"],
  ["teacher", "المعلم", "/admin/login?as=teacher", "Teacher"],
  ["admin", "الإدارة", "/admin/login", "Office"],
] as const;

export function LoginShell({ tab, children, en, onLang }: { tab: "parent" | "teacher" | "admin"; children: ReactNode; en?: boolean; onLang?: () => void }) {
  return (
    <main className="id-page min-h-dvh" dir={en ? "ltr" : undefined} lang={en ? "en" : undefined}>
      <header className="hd r text-center">
        <Pattern />
        <div className="hb">
          <Link href="/" className="ib" aria-label="رجوع">
            <Icon name="رجوع" size={22} className="turn" />
          </Link>
          {onLang && (
            <button type="button" className="ib ms-auto w-auto! px-3.5! font-bold" onClick={onLang} lang={en ? "ar" : "en"}>
              {en ? "العربية" : "English"}
            </button>
          )}
        </div>
        <Art k="primary-sage" w={140} alt="مجمع الطرباق القرآني" style={{ marginInline: "auto" }} />
      </header>
      <div className="pad">
        <div className="mx-auto max-w-[480px]">
          <nav className="seg" aria-label="نوع الحساب">
            {TABS.map(([k, t, href, e]) => (
              <Link
                key={k}
                href={href}
                replace
                aria-current={k === tab ? "page" : undefined}
                className="grid min-h-11 flex-1 place-items-center rounded-full text-[15px] font-medium aria-[current]:bg-white aria-[current]:font-bold"
              >
                {en ? e : t}
              </Link>
            ))}
          </nav>
          <div className="mt-6">{children}</div>
        </div>
      </div>
    </main>
  );
}
