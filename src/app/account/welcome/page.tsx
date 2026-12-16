import { redirect } from "next/navigation";
import { Welcome } from "@/components/account/AccountPanels";
import { PublicHeader } from "@/components/shell/PublicHeader";
import { currentUser } from "@/server/auth";
import { loadDB } from "@/server/store";

export const dynamic = "force-dynamic";

/** Consent and "Who are you?" after the first sign-in (Part B §17.2). */
export default async function WelcomePage() {
  await loadDB();
  const user = await currentUser();
  if (!user) redirect("/signin?next=/account/welcome");
  return (
    <>
      <PublicHeader />
      <main className="mx-auto max-w-lg px-4 py-12">
        <h1 className="font-serif text-4xl">{user.consentAt ? "Your details" : "One last thing"}</h1>
        <p className="mt-2 text-muted">A few words of consent, and what brings you here, so we can take you to the right place.</p>
        <Welcome initialName={user.name ?? ""} done={!!user.consentAt} />
      </main>
    </>
  );
}
