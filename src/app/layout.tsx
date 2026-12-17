import { TrialBar } from "@/components/account/PasswordForm";
import { testAccount } from "@/server/testAccounts";
import { portals } from "@/domain/portals";
import type { Metadata, Viewport } from "next";
import { Figtree, Fraunces, Noto_Serif_Devanagari } from "next/font/google";
import "./globals.css";
import { FeedbackTab } from "@/components/FeedbackTab";
import { BRAND } from "@/lib/brand";
import { session } from "@/lib/session";

const figtree = Figtree({ subsets: ["latin"], variable: "--font-figtree" });
const fraunces = Fraunces({ subsets: ["latin"], variable: "--font-fraunces", axes: ["opsz"] });
const deva = Noto_Serif_Devanagari({ subsets: ["devanagari"], variable: "--font-noto-deva", weight: ["400", "600"] });

export const metadata: Metadata = {
  title: `${BRAND.name}: ${BRAND.heroLine}`,
  description: `${BRAND.tagline} ${BRAND.englishTagline}`,
  openGraph: { title: `${BRAND.name} (${BRAND.devanagari})`, description: BRAND.tagline, siteName: BRAND.name },
};
export const viewport: Viewport = { themeColor: "#faf6ef", width: "device-width", initialScale: 1 };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const test = await testAccount();
  const { lang } = await session();
  return (
    <html lang={lang} className={`${figtree.variable} ${fraunces.variable} ${deva.variable}`}>
      <body className="min-h-screen font-sans antialiased">
        {test && <TrialBar label={test.label} href={test.portal ? portals[test.portal] : "/admin"} />}
        {children}
        <FeedbackTab />
      </body>
    </html>
  );
}
