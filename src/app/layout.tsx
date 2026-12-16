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
  title: `${BRAND.name}: plan an Indian wedding with your whole family`,
  description: BRAND.tagline,
  manifest: "/manifest.webmanifest",
};
export const viewport: Viewport = { themeColor: "#faf6ef", width: "device-width", initialScale: 1 };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const { lang } = await session();
  return (
    <html lang={lang} className={`${figtree.variable} ${fraunces.variable} ${deva.variable}`}>
      <body className="min-h-screen font-sans antialiased">
        {children}
        <FeedbackTab />
      </body>
    </html>
  );
}
