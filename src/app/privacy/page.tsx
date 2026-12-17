import { PublicFooter, PublicHeader } from "@/components/shell/PublicHeader";
import { BRAND } from "@/lib/brand";

export default function Privacy() {
  return (
    <>
      <PublicHeader />
      <main className="mx-auto max-w-2xl space-y-5 px-4 py-12 text-[15px] leading-relaxed">
        <h1 className="font-serif text-4xl">Privacy and terms, in plain language</h1>
        <p className="rounded-[6px] bg-warn-100 px-3 py-2 text-sm text-warn-600">Draft for the beta. It has not yet been reviewed by a lawyer, and a grievance officer has not yet been named.</p>
        <h2 className="font-serif text-2xl">What we keep</h2>
        <p>For username sign-in, we store your username and a salted password hash. You can delete these with your account.</p>
        <p>Your wedding plan: names, cities, dates, events, budget, the family members you add, and your guest list with phone numbers if you enter them. We use guest phone numbers only to help you reach your own guests. We never sell data and never show it to vendors unless you press "Share my contact" for a specific enquiry.</p>
        <h2 className="font-serif text-2xl">Access</h2>
        <p>A wedding you create is private to the device you created it on and to the family members you send personal invite links to. The two sample weddings are public and shared by everyone.</p>
        <h2 className="font-serif text-2xl">Usage data</h2>
        <p>We count what people do in the product (for example "a guest list was imported") to improve it. These counts are stored on our own server, contain no names, phone numbers or free text, and use no tracking cookies or third-party analytics.</p>
        <h2 className="font-serif text-2xl">Maps and vendor search</h2>
        <p>Vendor search sends only the pincode and category to the map provider (OpenStreetMap, or Google Maps if enabled). Results from Google Maps are covered by Google's terms and privacy policy and are not stored.</p>
        <h2 className="font-serif text-2xl">Vendor applications</h2>
        <p>Your browser saves an unfinished listing for up to seven days, excluding the contact fields. When you apply, we store your profile for review. Your contact name, review email, business pincode and unavailable dates stay private. Approved listings show your business phone, service areas, portfolio and offers to matching wedding plans. You can edit or delete your application in the vendor portal. Applications submitted without an account rely on a private browser cookie for access.</p>
        <h2 className="font-serif text-2xl">Payments</h2>
        <p>Platform payments are simulated test payments: no card, UPI or bank details are collected and no money moves. Payments you log as made outside are just notes in your plan.</p>
        <h2 className="font-serif text-2xl">Your rights</h2>
        <p>The couple can export everything as a file, or delete the wedding and every guest record, from Family and settings. Write to {BRAND.supportEmail} for anything else.</p>
      </main>
      <PublicFooter />
    </>
  );
}
