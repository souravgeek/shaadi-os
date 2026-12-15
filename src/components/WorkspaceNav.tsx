"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cx } from "@/lib/format";

const ITEMS = [
  { key: "home", path: "", icon: "◎" },
  { key: "events", path: "/events", icon: "✦" },
  { key: "vendors", path: "/vendors", icon: "❖" },
  { key: "budget", path: "/budget", icon: "₹" },
  { key: "guests", path: "/guests", icon: "☺" },
  { key: "checklist", path: "/checklist", icon: "✓" },
] as const;

export function WorkspaceNav({ id, labels, title, sub }: { id: string; labels: Record<string, string>; title: string; sub: string }) {
  const pathname = usePathname();
  const base = `/w/${id}`;
  const active = (p: string) => (p === "" ? pathname === base : pathname.startsWith(base + p));
  return (
    <>
      {/* desktop sidebar */}
      <aside className="sticky top-14 hidden h-fit w-52 shrink-0 md:block">
        <div className="mb-4 px-2">
          <div className="font-serif text-lg font-semibold leading-tight">{title}</div>
          <div className="text-xs text-muted">{sub}</div>
        </div>
        <nav className="space-y-0.5">
          {ITEMS.map((i) => (
            <Link key={i.key} href={base + i.path} className={cx("flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm", active(i.path) ? "bg-maroon-600 text-white" : "hover:bg-maroon-50")}>
              <span className="w-4 text-center opacity-80">{i.icon}</span>
              {labels[i.key]}
            </Link>
          ))}
        </nav>
        <Link href={`/onboarding/${id}?step=1`} className="mt-4 block px-2.5 text-xs text-muted hover:text-maroon-600">
          Edit wedding setup →
        </Link>
      </aside>
      {/* mobile bottom bar */}
      <nav className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-6 border-t border-line bg-paper/95 backdrop-blur md:hidden">
        {ITEMS.map((i) => (
          <Link key={i.key} href={base + i.path} className={cx("flex flex-col items-center gap-0.5 py-2 text-[11px]", active(i.path) ? "text-maroon-600" : "text-muted")}>
            <span className="text-base leading-none">{i.icon}</span>
            {labels[i.key]}
          </Link>
        ))}
      </nav>
    </>
  );
}
