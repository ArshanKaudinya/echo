import type { Metadata, Viewport } from "next";
import { IBM_Plex_Mono, Literata, Mukta } from "next/font/google";
import type { AppLanguage } from "@/contracts/enums";
import { getMessages } from "@/i18n/messages";
import { viewerLanguageOrEnglish } from "./viewer-language-or-english";
import "./globals.css";

const literata = Literata({ weight: ["500", "600"], subsets: ["latin"], display: "swap", variable: "--font-literata" });
const mukta = Mukta({
  weight: ["400", "500", "600"],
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
