import type { Metadata, Viewport } from "next";
import { IBM_Plex_Mono, Literata, Mukta } from "next/font/google";
import { Suspense } from "react";
import { StatusBanner } from "@/components/status-banner/status-banner";
import "./globals.css";

const literata = Literata({ weight: ["500", "600"], subsets: ["latin"], display: "swap", variable: "--font-literata" });
const mukta = Mukta({
  weight: ["400", "500", "600", "700"],
  subsets: ["latin", "devanagari"],
  display: "swap",
  variable: "--font-mukta",
});
const plexMono = IBM_Plex_Mono({
  weight: ["400", "500", "600"],
  subsets: ["latin"],
  display: "swap",
  preload: false,
  variable: "--font-plex-mono",
});

export const metadata: Metadata = {
  title: "Echo",
  description: "Replay your teacher's lectures and ask doubts about any line.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#faf8f3",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en-IN" className={`${literata.variable} ${mukta.variable} ${plexMono.variable} h-full`}>
      <body className="flex min-h-full flex-col bg-canvas font-sans text-ink">
        <Suspense fallback={null}>
          <StatusBanner />
        </Suspense>
        {children}
      </body>
    </html>
  );
}
