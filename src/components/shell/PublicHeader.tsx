import { portalLabels, portals, type PortalRole } from "@/domain/portals";
import { selectedPortal } from "@/server/portal";
import Link from "next/link";
import { BRAND } from "@/lib/brand";
import { testAccount } from "@/server/testAccounts";
import { currentUser } from "@/server/auth";

export function Wordmark({ small }: { small?: boolean }) {
  return (
    <Link href="/" className={`flex items-baseline gap-1.5 font-serif font-semibold tracking-tight text-ink ${small ? "text-lg" : "text-xl"}`} aria-label={BRAND.name}>
      {BRAND.name}
      <span className="max-[360px]:hidden font-deva text-sm font-normal text-maroon-700" aria-hidden>{BRAND.devanagari}</span>
    </Link>
  );
}

export async function PublicHeader({ context }: { context?: PortalRole | "admin" | "setup" | "restricted" }) {
  const selected = await selectedPortal();
  const role = context === "setup" ? (selected === "planner" ? "planner" : "couple") : context ?? selected;
  const focused = context === "setup" || context === "admin" || context === "restricted";
  const test = await testAccount();
  const user = await currentUser();
  return (
    <header className="border-b border-rule bg-ivory/90 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center gap-2 whitespace-nowrap px-4 sm:gap-4 py-3">
        <Wordmark />
        <span className="chip border border-line text-muted max-sm:hidden">Free beta</span>
        <nav className="ml-auto flex items-center gap-3 sm:gap-4 text-sm">
          {!test && !focused && <>
            <Link href="/guide" className="hidden hover:text-maroon-700 sm:inline">Guide</Link>
            <Link href="/ideas" className="hidden hover:text-maroon-700 sm:inline">Ideas</Link>
            {user ? <Link href="/account" className="max-w-24 truncate hover:text-maroon-700">Account</Link> : <Link href="/signin" className="hover:text-maroon-700">Sign in</Link>}
          </>}
          {!test && (role && role !== "admin" && role !== "restricted" && context !== "vendor"
            ? <Link href={portals[role]} className="btn-secondary min-h-9 px-2.5 py-1.5 sm:px-3.5">{portalLabels[role]}</Link>
            : <Link href="/" className="hover:text-maroon-700">{role ? "Switch role" : "Choose role"}</Link>)}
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
        <Link href="/" className="hover:text-ink">Choose role</Link>
      </div>
    </footer>
  );
}
