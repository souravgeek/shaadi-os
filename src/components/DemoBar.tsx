"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { LANGUAGES } from "@/lib/i18n";

const ROLES = [
  { id: "owner", label: "Couple (owner)" },
  { id: "primary_contact", label: "Primary contact" },
  { id: "family", label: "Family collaborator" },
];

/** Demo mode (assumption A3/A4): replaces phone-OTP login with a role switcher. */
export function DemoBar({ role, lang }: { role: string; lang: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const set = (k: string, v: string) => {
    document.cookie = `${k}=${v}; path=/; max-age=31536000; samesite=lax`;
    router.refresh();
  };
  return (
    <div className="sticky top-0 z-40 border-b border-line bg-ink text-[13px] text-white/90">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-4 gap-y-1 px-4 py-1.5">
        <Link href="/" className="font-serif text-base font-semibold text-white">
          Shaadi <span className="text-marigold-400">OS</span>
        </Link>
        <span className="chip bg-marigold-400/20 text-marigold-400">Demo mode</span>
        <label className="flex items-center gap-1.5">
          <span className="text-white/60">Acting as</span>
          <select value={role} onChange={(e) => set("role", e.target.value)} className="rounded bg-white/10 px-1.5 py-0.5 text-white outline-none">
            {ROLES.map((r) => (
              <option key={r.id} value={r.id} className="text-ink">{r.label}</option>
            ))}
          </select>
        </label>
        <select value={lang} onChange={(e) => set("lang", e.target.value)} className="rounded bg-white/10 px-1.5 py-0.5 text-white outline-none" aria-label="Language">
          {LANGUAGES.map((l) => (
            <option key={l.id} value={l.id} className="text-ink">{l.label}</option>
          ))}
        </select>
        <nav className="ml-auto flex items-center gap-3">
          <Link href="/vendor" className="hover:text-white">Vendor portal</Link>
          <Link href="/admin" className="hover:text-white">Admin</Link>
          <button
            disabled={busy}
            className="text-white/60 hover:text-white"
            onClick={async () => {
              if (!confirm("Reset all demo data to the seeded state?")) return;
              setBusy(true);
              await fetch("/api/demo/reset", { method: "POST" });
              setBusy(false);
              router.push("/");
              router.refresh();
            }}
          >
            Reset demo
          </button>
        </nav>
      </div>
    </div>
  );
}
