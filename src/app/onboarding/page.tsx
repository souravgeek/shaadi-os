import { redirect } from "next/navigation";
import { testAccount } from "@/server/testAccounts";
import { portals } from "@/domain/portals";
import Link from "next/link";
import { RoleWelcome } from "@/components/onboarding/RoleWelcome";
import { Wordmark } from "@/components/shell/PublicHeader";
import { currentUser, hasSessionCookie } from "@/server/auth";
import { loadDB } from "@/server/store";

export default async function Onboarding() {
  const test = await testAccount();
  if (test) redirect(test.portal ? portals[test.portal] : "/admin");
  if (!(await hasSessionCookie())) return <WelcomeScreen account={null} />;
  await loadDB();
  const user = await currentUser();
  const account = user ? { name: user.name, consented: !!user.consentAt, productEmails: user.productEmails,
    roleType: user.roleType } : null;
  return <WelcomeScreen account={account} />;
}

function WelcomeScreen({ account }: React.ComponentProps<typeof RoleWelcome>) {
  return <>
    <header className="mx-auto flex max-w-6xl items-center justify-between px-4 pt-6 text-sm">
      <Wordmark />
      <nav className="flex items-center gap-3"><Link href="/explore">Explore</Link>{account ? <Link href="/account">My account</Link> : <Link href="/signin" className="btn-secondary min-h-9 px-3 py-1.5">Sign in</Link>}</nav>
    </header>
    <RoleWelcome account={account} />
  </>;
}
