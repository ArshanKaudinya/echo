import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import type { AppLanguage } from "@/contracts/enums";
import { getMessages } from "@/i18n/messages";
import { viewerLanguageOrEnglish } from "./viewer-language-or-english";
import "./globals.css";

const literata = localFont({
  src: [{ path: "./fonts/literata/literata-latin-500-600.woff2", weight: "500 600", style: "normal" }],
  display: "swap",
  adjustFontFallback: "Times New Roman",
  variable: "--font-literata",
});
const mukta = localFont({
  src: [
    { path: "./fonts/mukta/mukta-latin-devanagari-400.woff2", weight: "400", style: "normal" },
    { path: "./fonts/mukta/mukta-latin-devanagari-500.woff2", weight: "500", style: "normal" },
    { path: "./fonts/mukta/mukta-latin-devanagari-600.woff2", weight: "600", style: "normal" },
  ],
  display: "swap",
  variable: "--font-mukta",
});
const plexMono = localFont({
  src: [
    { path: "./fonts/ibm-plex-mono/ibm-plex-mono-latin-400.woff2", weight: "400", style: "normal" },
    { path: "./fonts/ibm-plex-mono/ibm-plex-mono-latin-500.woff2", weight: "500", style: "normal" },
    { path: "./fonts/ibm-plex-mono/ibm-plex-mono-latin-600.woff2", weight: "600", style: "normal" },
  ],
  display: "swap",
  preload: false,
  variable: "--font-plex-mono",
});

const { shell } = getMessages("en");

export const metadata: Metadata = {
  title: { default: shell.appName, template: `%s · ${shell.appName}` },
  description: shell.description,
  openGraph: { title: shell.appName, description: shell.description, siteName: shell.appName, type: "website" },
};

const LANG_TAG: Record<AppLanguage, string> = { en: "en-IN", hi: "hi" };

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#faf8f3",
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const language = await viewerLanguageOrEnglish();
  return (
    <html lang={LANG_TAG[language]} className={`${literata.variable} ${mukta.variable} ${plexMono.variable} h-full`}>
      <body className="flex min-h-full flex-col bg-canvas font-sans text-ink">
        {children}
      </body>
    </html>
  );
}
