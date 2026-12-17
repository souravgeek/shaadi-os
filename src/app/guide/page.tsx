import Link from "next/link";
import { PublicFooter, PublicHeader } from "@/components/shell/PublicHeader";
import { BRAND } from "@/lib/brand";

const MODULES: [string, string, string[]][] = [
  ["Roles and permissions", "Start planning opens a short tour. Pick your connection to the wedding to find your next step.", ["Couples and planners can create a wedding. Invited collaborators can paste their personal link.", "In Family and settings, couples can assign roles, see each person’s access and create invitation links.", "Admins can review role permissions across all weddings in the admin console."]],
  ["Onboarding", "Nine short questions build your plan: events with times, a dated checklist, a budget split, menus and room estimates.", ["Pick your tradition and community (interfaith: pick both).", "Add where you live and the venue area's pincode.", "Set the budget and who pays what share.", "Switch events on or off and check the guest numbers.", "Add family members and a primary contact with a phone number.", "Press Create my plan. You can reopen the same wizard later from Edit setup."]],
  ["Events", "Every event on one timeline, with a visible on/off switch and what switching it changes.", ["Turn an event off: the impact line shows meals, vendors and money removed.", "Edit times, city, pincode and dress code.", "Read the Checks panel for overlaps, the 10 pm outdoor limit and prayer times."]],
  ["Vendors", "Search real businesses near the venue pincode, shortlist, log calls and quotes. Sample weddings also have sample partner vendors for the full quote and booking flow.", ["Open a category and search by pincode and radius.", "Shortlist, call or WhatsApp, and log what happened.", "When you book, mark it: progress, budget and tasks update."]],
  ["Vendor applications", "List a business through For vendors. Approved profiles appear in matching wedding plans.", ["Select your primary service, cities and unavailable dates.", "Add packages or request custom quotes and provide your portfolio and business contact.", "Review the listing before submitting. Return to the vendor portal to track feedback, edit or withdraw."]],
  ["Guests and calls", "Households, per-event invitations, RSVP links that need no login, family quotas and simulated RSVP calls.", ["Import from a sheet; duplicates are flagged first.", "Send each household its RSVP link on WhatsApp.", "Watch the capacity table: planned against invited against confirmed."]],
  ["Communication Hub", "Rehearse personalised updates and invitations without contacting anyone or changing guest replies.", ["Choose WhatsApp or AI Calls and check a recipient preview.", "Run a test and inspect Delivery Reports.", "Save a test schedule under Automations and rehearse a date."]],
  ["Menu", "One menu per event; plates come from RSVPs; cost per plate includes service, crockery, wastage and GST.", ["Start from a community template.", "Add or remove dishes; Jain and halal gaps are flagged.", "Freeze the menu to save a numbered version."]],
  ["Rooms and travel", "Rooms needed each night from guests who asked for a stay; auto-allocation that keeps households together.", ["Add hotel blocks.", "Auto-allocate, then drag a household to change it.", "Download the rooming list; changes since you sent it are shown."]],
  ["Budget and payments", "Planned, committed and paid per category, who paid what between the families, and a ledger for real cash and UPI payments.", ["Approve and pay vendor requests (test mode).", "Log payments you make outside the platform.", "Export the ledger as CSV."]],
  ["Tasks and rituals", "A checklist worked back from your date, one owner per task, samagri lists with buy-by dates.", ["Filter to Mine, a side, Overdue or This week.", "Booking a vendor ticks its task automatically."]],
  ["Day-of", "Run-of-show per event; a delay moves every later block and queues notes for vendors; vendor check-in; emergency sheet.", ["Mark a block 40 minutes late.", "Check vendors in as they arrive."]],
  ["Feedback", "The Feedback tab on every page, and a public ideas board after review.", ["Choose Idea, Problem, Confusing, Compliment or Add my tradition."]],
];

const FLOW1: [string, string, string][] = [
  ["Open the sample wedding Ananya & Rohan", "Every Indian wedding is a family project run on WhatsApp. Here is the same project as one plan.", "Home shows the countdown, the next three moves and where you stand."],
  ["Read Your next three moves and Where you stand", "It tells you what's missing, not just what exists.", "Caterer, decorator and makeup are open; rooms are short on the busiest night."],
  ["Events: switch Cocktail party on, then off", "Every switch shows what it does to meals, vendors and budget.", "The impact line changes; Home, Guests, Menu and Budget read the same list."],
  ["Vendors, Caterer: search pincode 302001 within 10 km", "These businesses are real. Prices and availability come from them, so we ask for quotes instead of inventing numbers.", "Real caterers near Jaipur with attribution; shortlist one; see Invite to Taiyaari."],
  ["Still in Caterer: share contact with a sample partner; Demo panel, Simulate vendor replies; counter-offer", "Bargaining is part of Indian weddings, so it's part of the product.", "Quote versions listed; the revised quote meets you halfway."],
  ["Accept the quote; Simulate vendor replies again; approve and pay the advance in the test checkout", "One action updates progress, budget and the checklist.", "Progress ring rises, Book caterer is ticked, the vendor's date is blocked."],
  ["Menu: open Sangeet, read the plates and diet split, freeze it", "Plate counts come from RSVPs, so you stop guessing.", "A numbered version is saved."],
  ["Guests: Demo panel, Simulate RSVP wave", "Replies flow into every count.", "Capacity table, menu plates and room nights all move."],
  ["Stay and travel: Auto-allocate, then move one family", "The grandparents go first and stay near the venue.", "Rooming list shows what changed since it was sent."],
  ["Budget: switch Viewing as to Rajesh Kapoor and approve the ₹4 lakh milestone", "Everyone sees who paid what, so there are no awkward conversations.", "His approval is recorded as 1 of 2; switch back to Ananya to complete it."],
  ["Demo panel, Time travel to One week to go; Day-of: mark the Baraat 40 minutes late", "Delays flow to the caterer, band and photographer automatically.", "Times shift and vendor notices are queued."],
  ["Feedback tab: send an idea; Viewing as, Admin", "And this is how we learn what to build next.", "Feedback, funnel and the readable audit log in the admin console."],
];

const FLOW2: [string, string, string][] = [
  ["Start planning, Fill with sample couple, choose Muslim and Hyderabadi, Hyderabad 500034, leave the date open", "We don't use one template for every Muslim wedding: Hyderabadi, Awadhi and Bohra weddings differ.", "Mangni, Manjha, Mehendi, Dholki, Nikah, Jaloos and Dawat-e-Walima; dates pending and a consultation task."],
  ["Events: set a date, open Nikah", "The plan respects prayer timings.", "Maghrib (sunset) for that date and city is flagged with a break."],
  ["Vendors, Caterer: search 500081 and read What to ask", "Catering is the largest line and the largest source of arguments.", "Real caterers, 'ask for a quote' instead of prices."],
  ["Menu: Walima from the Hyderabadi dawat template", "No alcohol options appear because this event is alcohol-free.", "Biryani and haleem counts, plates and cost per plate."],
  ["Family and settings: invite the groom's uncle with a 30-guest quota", "The uncle adds his own guests within his quota, and nobody argues about it later.", "Over-quota names wait for the couple's approval."],
  ["Documents", "The legal paperwork is a checklist, not a surprise.", "Nikahnama, Mehr and registration steps."],
  ["Budget: log a cash advance", "Most wedding payments are in cash. We track them instead of pretending otherwise.", "Real paid updates; mark the vendor as confirmed."],
  ["Switch to हिन्दी, then a phone-sized window", "Parents will use this on a phone, in their language.", "Navigation and key labels switch; the bottom tab bar appears."],
  ["Family and settings: Export my data and Delete (don't confirm)", "Guest data belongs to the family. They can take it or delete it.", "Both explained in plain words."],
];

export default async function Guide({ searchParams }: { searchParams: Promise<{ present?: string }> }) {
  const { present } = await searchParams;
  return (
    <>
      <PublicHeader />
      <main className="mx-auto max-w-4xl space-y-14 px-4 py-12">
        <header>
          <h1 className="font-serif text-5xl">Product guide</h1>
          <p className="mt-3 text-lg text-muted">How {BRAND.name} works, a short page for each part, and two walkthroughs you can run on the sample weddings.</p>
          <nav className="mt-4 flex flex-wrap gap-3 text-sm"><a href="#how" className="underline">How it works</a><a href="#modules" className="underline">Module guides</a><a href="#demos" className="underline">Demo walkthroughs</a><a href="#faq" className="underline">FAQ</a><a href="#glossary" className="underline">Glossary</a></nav>
        </header>

        <section id="how">
          <h2 className="font-serif text-3xl">How it works</h2>
          <ol className="mt-4 list-decimal space-y-2 pl-5">
            <li>Answer nine questions about your tradition, cities, dates, budget, events and family.</li>
            <li>Your plan is generated: events with times, a dated checklist, a budget split, menus and room estimates.</li>
            <li>Invite family members with personal links. Each sees their own part.</li>
            <li>Find vendors near your venue, log calls and quotes, and book.</li>
            <li>Track guests, rooms, menus and money until the day, then run the day from Day-of.</li>
          </ol>
          <div className="mt-4 grid aspect-video place-items-center rounded-[10px] border border-dashed border-line text-sm text-muted">One-minute video: coming soon</div>
        </section>

        <section id="modules" className="space-y-6">
          <h2 className="font-serif text-3xl">Module guides</h2>
          {MODULES.map(([name, what, steps]) => (
            <div key={name} className="border-t border-rule pt-4">
              <h3 className="font-serif text-xl">{name}</h3>
              <p className="mt-1 text-muted">{what}</p>
              <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm">{steps.map((s) => <li key={s}>{s}</li>)}</ol>
            </div>
          ))}
        </section>

        <section id="demos" className="space-y-10">
          <h2 className="font-serif text-3xl">Demo walkthroughs</h2>
          <p className="text-muted">Before each run: open the Demo panel (Shift+D) and press Reset demo. Both flows use only the panel's buttons; no manual edits. About 12 to 15 minutes each.</p>
          {[["Flow 1: Hindu Punjabi destination wedding", "Ananya & Rohan, Jaipur, about 12 weeks to go, ₹45 L, five events, 248 invited. Personas: the couple, a vendor, Rajesh (primary contact), admin.", "/w/wed_demo_hindu", FLOW1], ["Flow 2: Muslim Hyderabadi wedding", "A fresh couple created in onboarding, date not decided, ₹30 L, about 250 guests, halal and prayer-time needs. Zoya & Arman's sample wedding shows the same tradition further along.", "/onboarding/new", FLOW2]].map(([title, story, href, steps]) => (
            <div key={title as string}>
              <h3 className="font-serif text-2xl">{title as string}</h3>
              <p className="mt-1 text-sm text-muted">{story as string}</p>
              <Link href={href as string} className="btn-primary mt-3">Start this demo</Link>
              <div className="mt-4 overflow-x-auto">
                <table className="w-full min-w-[640px] text-sm">
                  <thead className="text-left text-xs text-muted"><tr><th className="w-8 py-2">#</th><th className="font-medium">Do this</th>{present === "1" && <th className="font-medium">Say this</th>}<th className="font-medium">You should see</th></tr></thead>
                  <tbody className="divide-y divide-rule align-top">
                    {(steps as [string, string, string][]).map(([a, say, see], i) => (
                      <tr key={i}><td className="py-2 tnum text-muted">{i + 1}</td><td className="py-2 pr-4">{a}</td>{present === "1" && <td className="py-2 pr-4 italic text-muted">"{say}"</td>}<td className="py-2">{see}</td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ))}
          {present === "1" && (
            <div className="rounded-[10px] border border-line bg-paper p-5 text-sm">
              <h3 className="font-serif text-xl">Presenter checklist</h3>
              <ul className="mt-2 list-disc space-y-1 pl-5"><li>Reset demo, then reload the home page.</li><li>Time travel back to Today.</li><li>Switch the Demo panel to Present to hide it and enlarge text.</li><li>Have a pincode ready (302001 Jaipur, 500081 Hyderabad). If live search is slow, say so and move on to the sample partner.</li><li>Objection "are the vendors real?": public listings are real businesses; sample partners are labelled Sample.</li><li>Objection "is money safe?": payments are test-mode until a regulated payment partner is live.</li></ul>
            </div>
          )}
        </section>

        <section id="faq">
          <h2 className="font-serif text-3xl">FAQ</h2>
          <dl className="mt-4 space-y-4">
            {[
              ["Is it free?", "Yes, while we are in beta. Vendor commissions and featured listings exist in the design but are switched off."],
              ["How will you make money?", "Later, a commission on bookings that happen through the platform and a small payment fee, shown openly to vendors. Couples won't pay hidden charges."],
              ["Is my data safe?", "Your wedding is private to your device and the family members you invite. You can export or delete it at any time. Usage counts have no names or numbers."],
              ["How do payments work?", "Platform payments are test payments for now: you can try approving and paying, but no real money moves. Log real cash, UPI and bank payments as payments made outside."],
              ["Are the vendors real?", "Public listings come from map data and are real businesses near your venue. The sample weddings also have sample partner vendors, clearly labelled, so you can try quotes and bookings."],
            ].map(([q, a]) => <div key={q}><dt className="font-medium">{q}</dt><dd className="mt-1 text-muted">{a}</dd></div>)}
          </dl>
        </section>

        <section id="glossary">
          <h2 className="font-serif text-3xl">Glossary</h2>
          <dl className="mt-4 grid gap-x-8 gap-y-3 sm:grid-cols-2">
            {[
              ["Muhurat", "An auspicious time chosen by the pandit, usually for the pheras."],
              ["Pheras / Saptapadi", "The seven rounds around the sacred fire in a Hindu wedding."],
              ["Nikah", "The Islamic marriage contract, with consent (ijab-o-qubool), witnesses and Mehr."],
              ["Mehr", "The amount the groom gives the bride, recorded in the nikahnama."],
              ["Walima", "The reception the groom's family hosts after the Nikah."],
              ["Rooming list", "The list a hotel needs: who stays in which rooms, on which nights."],
              ["Run-of-show", "The minute-by-minute plan for an event."],
              ["Samagri", "Items needed for a ritual: havan material, kalash, flowers and so on."],
            ].map(([k, v]) => <div key={k}><dt className="font-medium">{k}</dt><dd className="text-sm text-muted">{v}</dd></div>)}
          </dl>
        </section>
      </main>
      <PublicFooter />
    </>
  );
}
