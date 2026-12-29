import type { Metadata, Viewport } from "next";
import { JetBrains_Mono, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-jakarta",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-jetbrains",
  display: "swap",
});

export const metadata: Metadata = {
  title: "LedgerPulse — Personal Finance & Self-Healing Tracker",
  description:
    "Modern Bento finance tracker with visual screenshot bug reporting and automatic fixes.",
};

export const viewport: Viewport = {
  themeColor: "#F3F4F8",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      className={`${plusJakarta.variable} ${jetbrainsMono.variable}`}
    >
      <body className="min-h-screen bg-[#F3F4F8] font-sans text-slate-900 antialiased selection:bg-sky-200/70 selection:text-slate-900">
        {children}
      </body>
    </html>
  );
}
