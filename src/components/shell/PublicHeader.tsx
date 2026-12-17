import Link from "next/link";
import { BRAND } from "@/lib/brand";
import { authConfig, currentUser } from "@/server/auth";

export function Wordmark({ small }: { small?: boolean }) {
  return (
    <Link href="/" className={`flex items-baseline gap-1.5 font-serif font-semibold tracking-tight text-ink ${small ? "text-lg" : "text-xl"}`} aria-label={BRAND.name}>
      {BRAND.name}
      <span className="max-[360px]:hidden font-deva text-sm font-normal text-maroon-700" aria-hidden>{BRAND.devanagari}</span>
    </Link>
  );
}

export async function PublicHeader() {
  const { phone, google } = authConfig();
  const user = await currentUser();
  return (
    <header className="border-b border-rule bg-ivory/90 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center gap-2 whitespace-nowrap px-4 sm:gap-4 py-3">
        <Wordmark />
        <span className="chip border border-line text-muted max-sm:hidden">Free beta</span>
        <nav className="ml-auto flex items-center gap-3 sm:gap-4 text-sm">
          <Link href="/guide" className="hidden hover:text-maroon-700 sm:inline">Guide</Link>
          <Link href="/ideas" className="hidden hover:text-maroon-700 sm:inline">Ideas</Link>
          <Link href="/vendor" className="hidden hover:text-maroon-700 sm:inline">For vendors</Link>
          {user ? <Link href="/account" className="hover:text-maroon-700">{user.name?.split(" ")[0] ?? "Account"}</Link> : (phone || google) && <Link href="/signin" className="hover:text-maroon-700">Sign in</Link>}
          <Link href="/onboarding" className="btn-primary min-h-9 px-2.5 py-1.5 sm:px-3.5">Start planning</Link>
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
        <Link href="/vendor" className="hover:text-ink">Vendor portal</Link>
      </div>
    </footer>
  );
}
