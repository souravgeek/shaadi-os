import Link from "next/link";
import { Wordmark } from "@/components/shell/PublicHeader";
import { VendorOnboarding } from "@/components/vendor/VendorOnboarding";
import { currentUser } from "@/server/auth";
import { loadDB } from "@/server/store";
import { myApplication, vendorAccess } from "@/server/vendorApplications";

export default async function VendorSignup() {
  await loadDB();
  const user = await currentUser();
  const application = myApplication(await vendorAccess());
  return <>
    <header className="border-b border-line bg-paper">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4">
        <Wordmark /><Link href="/vendor" className="btn-ghost">Vendor portal</Link>
      </div>
    </header>
    <VendorOnboarding initial={application} user={user ? { id: user.id, name: user.name, email: user.email } : null} />
  </>;
}
