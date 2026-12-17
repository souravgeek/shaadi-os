import Link from "next/link";
import { RoleWelcome } from "@/components/onboarding/RoleWelcome";
import { Wordmark } from "@/components/shell/PublicHeader";
import { currentUser, hasSessionCookie } from "@/server/auth";
import { loadDB } from "@/server/store";

export default async function Onboarding() {
  if (!(await hasSessionCookie())) return <WelcomeScreen account={null} />;
  const db = await loadDB();
  const user = await currentUser();
  const account = user ? { name: user.name, consented: !!user.consentAt, productEmails: user.productEmails,
    roleType: user.roleType, hasPlan: user.memberships.some(m => db.weddings.some(w => w.id === m.weddingId)) } : null;
  return <WelcomeScreen account={account} />;
}

function WelcomeScreen({ account }: React.ComponentProps<typeof RoleWelcome>) {
  return <>
    <header className="mx-auto flex max-w-6xl items-center justify-between px-4 pt-6 text-sm">
      <Wordmark />
      {account ? <Link href="/account">My account</Link> : <Link href="/signin" className="text-maroon-700">Sign in</Link>}
    </header>
    <RoleWelcome account={account} />
  </>;
}
