import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import { StatusBanner } from "@/components/status-banner/status-banner";
import "./globals.css";

export const metadata: Metadata = {
  title: "Echo",
  description: "Your teacher's classes, ready to answer your doubts.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#f7f1e3",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="flex min-h-full flex-col bg-paper text-ink">
        <Suspense fallback={null}>
          <StatusBanner />
        </Suspense>
        {children}
      </body>
    </html>
  );
}
