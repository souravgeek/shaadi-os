import type { Metadata, Viewport } from "next";
import { Fraunces, Inter } from "next/font/google";
import "./globals.css";
import { DemoBar } from "@/components/DemoBar";
import { session } from "@/lib/session";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });
const fraunces = Fraunces({ subsets: ["latin"], variable: "--font-fraunces" });

export const metadata: Metadata = {
  title: "Shaadi OS: plan your wedding in one place",
  description: "Plan and run an Indian wedding: vendors, budget, guests, rituals and payments in one workspace.",
  manifest: "/manifest.webmanifest",
};
export const viewport: Viewport = { themeColor: "#8a2241", width: "device-width", initialScale: 1 };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const { role, lang } = await session();
  return (
    <html lang={lang} className={`${inter.variable} ${fraunces.variable}`}>
      <body className="min-h-screen font-sans antialiased">
        <DemoBar role={role} lang={lang} />
        {children}
      </body>
    </html>
  );
}
