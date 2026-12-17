import Link from "next/link";
import { RoleWelcome } from "@/components/onboarding/RoleWelcome";
import { Wordmark } from "@/components/shell/PublicHeader";
import { authConfig, currentUser, hasSessionCookie } from "@/server/auth";
import { loadDB } from "@/server/store";

export default async function Onboarding() {
  if (!(await hasSessionCookie())) return <WelcomeScreen account={null} />;
  await loadDB();
  const user = await currentUser();
  const account = user ? { name: user.name, consented: !!user.consentAt, productEmails: user.productEmails,
    roleType: user.roleType } : null;
  return <WelcomeScreen account={account} />;
}

function WelcomeScreen({ account }: React.ComponentProps<typeof RoleWelcome>) {
  const { phone, google } = authConfig();
  return <>
    <header className="mx-auto flex max-w-6xl items-center justify-between px-4 pt-6 text-sm">
      <Wordmark />
      <nav className="flex gap-3"><Link href="/explore">Explore</Link>{account ? <Link href="/account">My account</Link> : (phone || google) && <Link href="/signin" className="text-maroon-700">Sign in</Link>}</nav>
    </header>
    <RoleWelcome account={account} />
  </>;
}
