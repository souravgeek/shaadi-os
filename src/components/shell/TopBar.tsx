"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { BRAND } from "@/lib/brand";
import { cx } from "@/lib/format";
import { Icon } from "../Icon";

export interface Person { id: string; name: string; relation: string; role: string; roleLabel: string }

export function setCookie(k: string, v: string, days = 365) {
  document.cookie = `${k}=${encodeURIComponent(v)}; path=/; max-age=${days * 86400}; samesite=lax`;
}

export function TopBar({ id, couple, isDemo, daysToGo, viewer, people, lang, readOnly, account }: { id: string; couple: string; isDemo: boolean; daysToGo?: number; viewer: { name: string; relation?: string; roleLabel: string; contactId?: string; isOwnerView: boolean }; people: Person[]; lang: string; readOnly: boolean; account: string | null }) {
  const router = useRouter();
  const path = usePathname();
  const [menu, setMenu] = useState(false);
  const [toast, setToast] = useState("");
  const onHome = path === `/w/${id}`;
  const switchTo = (p?: Person) => {
    setCookie("persona", p?.id ?? "");
    setMenu(false);
    setToast(p ? `Now viewing as ${p.name.split(" ")[0]}` : "Back to the couple's view");
    setTimeout(() => setToast(""), 3000);
    router.refresh();
  };
  const initials = viewer.name.split(" ").map((x) => x[0]).slice(0, 2).join("");
  const canSwitch = isDemo || viewer.isOwnerView;
  const others = people.filter((p) => p.role !== "owner" || isDemo);
  return (
    <header className="sticky top-0 z-30 border-b border-rule bg-ivory/95 backdrop-blur">
      {!isDemo && !account && !readOnly && (
        <div className="bg-marigold-100 px-4 py-1.5 text-center text-xs text-warn-600">
          This plan lives on this device only. <Link className="font-semibold underline" href={`/signin?next=/w/${id}`}>Sign in</Link> to open it on your phone and other devices.
        </div>
      )}
      {readOnly && <div className="bg-info-100 px-4 py-1 text-center text-xs text-info-600">Support view: read-only. Every view is logged.</div>}
      <div className="mx-auto flex max-w-[1320px] items-center gap-3 px-4 py-2.5">
        <Link href="/" className="flex items-baseline gap-1 font-serif text-lg font-semibold">{BRAND.name}<span className="hidden font-deva text-xs font-normal text-maroon-700 sm:inline" aria-hidden>{BRAND.devanagari}</span></Link>
        <span className="hidden text-line sm:inline">/</span>
        <Link href={`/w/${id}`} className="hidden truncate text-sm font-medium sm:inline">{couple}</Link>
        {isDemo && <span className="chip border border-line text-muted">Sample wedding</span>}
        {!onHome && daysToGo !== undefined && <span className="hidden text-sm text-muted lg:inline">{daysToGo >= 0 ? `${daysToGo} days to go` : `${-daysToGo} days since the wedding`}</span>}
        <div className="ml-auto flex items-center gap-2">
          <Link href={account ? "/account" : `/signin?next=/w/${id}`} className="hidden text-sm text-muted hover:text-ink sm:inline">{account ? account.split(" ")[0] : "Sign in"}</Link>
          <select aria-label="Language" value={lang} onChange={(e) => { setCookie("lang", e.target.value); router.refresh(); }} className="min-h-9 rounded-[6px] border border-line bg-paper px-2 text-sm">
            <option value="en">English</option>
            <option value="hi">हिन्दी</option>
          </select>
          {canSwitch ? (
            <div className="relative">
              <button onClick={() => setMenu(!menu)} className="flex min-h-9 items-center gap-2 rounded-full border border-line bg-paper py-1 pl-1 pr-3 text-left text-sm" aria-haspopup="menu" aria-expanded={menu}>
                <span className="grid h-7 w-7 place-items-center rounded-full bg-ink text-xs font-semibold text-ivory">{initials}</span>
                <span className="hidden max-w-64 truncate md:inline">
                  <span className="text-muted">Viewing as </span>
                  {viewer.name}
                  {viewer.relation ? `, ${viewer.relation}` : ""} <span className="text-muted">({viewer.roleLabel})</span>
                </span>
                <Icon name="chevron" size={14} />
              </button>
              {menu && (
                <div role="menu" className="absolute right-0 mt-1 w-72 rounded-[10px] border border-line bg-paper p-1 shadow-lg">
                  <div className="px-3 py-2 text-xs text-muted">{isDemo ? "See the plan as another family member. The same permission checks apply." : "Preview what a family member sees."}</div>
                  {others.map((p) => (
                    <button key={p.id} role="menuitem" onClick={() => switchTo(p)} className={cx("flex w-full items-center justify-between rounded-[6px] px-3 py-2 text-left text-sm hover:bg-rule", viewer.contactId === p.id && "bg-rule")}>
                      <span>{p.name}<span className="block text-xs text-muted">{p.relation}</span></span>
                      <span className="text-xs text-muted">{p.roleLabel}</span>
                    </button>
                  ))}
                  {isDemo && (
                    <>
                      <Link role="menuitem" href="/vendor" className="block rounded-[6px] px-3 py-2 text-sm hover:bg-rule">Vendor (sample vendor portal)</Link>
                      <button role="menuitem" onClick={() => { setCookie("persona", "admin"); router.push("/admin"); }} className="block w-full rounded-[6px] px-3 py-2 text-left text-sm hover:bg-rule">Admin (support view)</button>
                    </>
                  )}
                  {!isDemo && viewer.contactId && people.find((p) => p.id === viewer.contactId)?.role !== "owner" && (
                    <button role="menuitem" onClick={() => switchTo(undefined)} className="block w-full rounded-[6px] px-3 py-2 text-left text-sm font-medium hover:bg-rule">Exit preview</button>
                  )}
                </div>
              )}
            </div>
          ) : (
            <span className="flex items-center gap-2 text-sm"><span className="grid h-7 w-7 place-items-center rounded-full bg-ink text-xs font-semibold text-ivory">{initials}</span><span className="hidden md:inline">{viewer.name}</span></span>
          )}
        </div>
      </div>
      {toast && <div role="status" className="fixed bottom-20 left-1/2 z-50 -translate-x-1/2 rounded-full bg-ink px-4 py-2 text-sm text-ivory md:bottom-6">{toast}</div>}
    </header>
  );
}
