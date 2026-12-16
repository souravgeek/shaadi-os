import Link from "next/link";
import { BRAND } from "@/lib/brand";

export function Wordmark({ small }: { small?: boolean }) {
  return (
    <Link href="/" className={`font-serif font-semibold tracking-tight text-ink ${small ? "text-lg" : "text-xl"}`}>
      {BRAND.name}
    </Link>
  );
}

export function PublicHeader() {
  return (
    <header className="border-b border-rule bg-ivory/90 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center gap-4 px-4 py-3">
        <Wordmark />
        <span className="chip border border-line text-muted">Free beta</span>
        <nav className="ml-auto flex items-center gap-4 text-sm">
          <Link href="/guide" className="hidden hover:text-maroon-700 sm:inline">Guide</Link>
          <Link href="/ideas" className="hidden hover:text-maroon-700 sm:inline">Ideas</Link>
          <Link href="/vendor" className="hidden hover:text-maroon-700 sm:inline">For vendors</Link>
          <Link href="/onboarding/new" className="btn-primary min-h-9 py-1.5">Start planning</Link>
        </nav>
      </div>
    </header>
  );
}

export function PublicFooter() {
  return (
    <footer className="mt-20 border-t border-rule">
      <div className="mx-auto flex max-w-6xl flex-wrap gap-x-6 gap-y-2 px-4 py-6 text-sm text-muted">
        <span>{BRAND.name} · free while in beta</span>
        <Link href="/guide" className="hover:text-ink">Product guide</Link>
        <Link href="/ideas" className="hover:text-ink">Ideas board</Link>
        <Link href="/privacy" className="hover:text-ink">Privacy and terms</Link>
        <Link href="/vendor" className="hover:text-ink">Vendor portal (sample)</Link>
      </div>
    </footer>
  );
}
