import type { Metadata, Viewport } from "next";
import "./globals.css";
import "./brutal.css";
import { RegisterSW } from "@/components/RegisterSW";
import { THEME_BOOT } from "@/components/ThemeSwitch";

export const metadata: Metadata = {
  title: "Piggyback",
  description: "Piggyback on trips already happening.",
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: "Piggyback", statusBarStyle: "default" },
  icons: { icon: "/icon-192.png", apple: "/apple-touch-icon.png" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#e8456b",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOT }} />
      </head>
      <body suppressHydrationWarning>
        {children}
        <RegisterSW />
      </body>
    </html>
  );
}
