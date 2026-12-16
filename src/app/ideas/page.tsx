import { IdeasBoard } from "@/components/ideas/IdeasBoard";
import { PublicFooter, PublicHeader } from "@/components/shell/PublicHeader";
import { publicIdeas } from "@/server/community";
import { loadDB } from "@/server/store";

export const dynamic = "force-dynamic";

export default async function Ideas() {
  await loadDB();
  const ideas = publicIdeas();
  return (
    <>
      <PublicHeader />
      <main className="mx-auto max-w-3xl px-4 py-12">
        <h1 className="font-serif text-4xl">Ideas board</h1>
        <p className="mt-2 text-muted">Suggestions from families using the beta, after a quick review. Vote for what you want next; use the Feedback tab on any page to add yours or to ask for your tradition.</p>
        <IdeasBoard ideas={ideas.map((i) => ({ id: i.id, type: i.type, area: i.area, message: i.message, status: i.status, votes: i.votes, reply: i.reply }))} />
        <section className="mt-12">
          <h2 className="font-serif text-2xl">Shipped in this release</h2>
          <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-muted">
            <li>New weddings are saved properly on the live site (they were lost before).</li>
            <li>Family roles that change what each person sees and can do, with personal invite links.</li>
            <li>Menu planner with plate counts from RSVPs; rooms by night with auto-allocation; day-of run-of-show with delay cascade.</li>
            <li>Vendor search near your venue's pincode, with shortlists and a call log.</li>
            <li>Test-mode payments, plus a ledger for cash, UPI and bank payments you make yourself.</li>
          </ul>
        </section>
      </main>
      <PublicFooter />
    </>
  );
}
