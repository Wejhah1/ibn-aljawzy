"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { globalSearchStudentsAction, type GlobalSearchStudent } from "@/app/admin/(protected)/global-search-actions";
import { ALL_NAV } from "@/lib/nav";
import { Icon, Row, Sq } from "@/components/id/ui";

const OPEN_EVENT = "open-command-palette";

// يفتح البحث السريع من أي زر (مثل زر البحث في شريط الجوال) بدل الاعتماد على Ctrl+K وحده.
export function openCommandPalette() {
  window.dispatchEvent(new Event(OPEN_EVENT));
}

export function CommandPalette() {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [students, setStudents] = useState<GlobalSearchStudent[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);
  const router = useRouter();

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((o) => !o);
      }
      if (e.key === "Escape") setOpen(false);
    };
    const openHandler = () => setOpen(true);
    window.addEventListener("keydown", handler);
    window.addEventListener(OPEN_EVENT, openHandler);
    return () => {
      window.removeEventListener("keydown", handler);
      window.removeEventListener(OPEN_EVENT, openHandler);
    };
  }, []);

  useEffect(() => {
    if (open) setTimeout(() => inputRef.current?.focus(), 50);
    else {
      setQuery("");
      setStudents([]);
    }
  }, [open]);

  useEffect(() => {
    if (!query.trim()) {
      setStudents([]);
      return;
    }
    const t = setTimeout(async () => {
      setStudents(await globalSearchStudentsAction(query));
    }, 200);
    return () => clearTimeout(t);
  }, [query]);

  const filteredNav = ALL_NAV.filter((n) => n.label.includes(query.trim()));

  if (!open) return null;

  const go = (href: string) => {
    router.push(href);
    setOpen(false);
  };

  return (
    <div className="id-page fixed inset-0 z-[60] flex items-start justify-center px-3 pt-[calc(12px+env(safe-area-inset-top))] md:pt-[10vh]" style={{ background: "rgb(12 42 31 / 0.55)" }} onClick={() => setOpen(false)}>
      <div role="dialog" aria-modal="true" aria-label="بحث" className="w-full max-w-[560px] rounded-[26px] bg-surface p-3" onClick={(e) => e.stopPropagation()}>
        <label className="srch">
          <Icon name="بحث" size={22} />
          <input ref={inputRef} type="search" enterKeyHint="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="اسم الطالب أو رقمه، أو اسم صفحة" aria-label="بحث" />
          <button type="button" className="lnk" onClick={() => setOpen(false)}>
            إغلاق
          </button>
        </label>
        <div className="mt-3 max-h-[60dvh] space-y-3 overflow-y-auto">
          {students.length > 0 && (
            <div className="list">
              {students.map((s) => (
                <Row key={s.id} start={<Sq icon="طالب" />} title={s.full_name} sub={`رقم ${s.code}`} onClick={() => go(`/admin/students/${s.id}`)} />
              ))}
            </div>
          )}
          {filteredNav.length > 0 && (
            <div className="list">
              {filteredNav.map((n) => (
                <Row key={n.href} start={<Sq icon={n.icon} />} title={n.label} sub={n.sub || undefined} onClick={() => go(n.href)} />
              ))}
            </div>
          )}
          {query && students.length === 0 && filteredNav.length === 0 && <p className="wcard text-center">لا طالب ولا صفحة بهذا الاسم.</p>}
        </div>
      </div>
    </div>
  );
}
