import type { Metadata, Viewport } from "next";
import { Playfair_Display } from "next/font/google";
import { cookies } from "next/headers";
import "./globals.css";
import { Saved } from "./toast";

const playfair = Playfair_Display({ variable: "--font-playfair", subsets: ["latin"], weight: "700" });

export const metadata: Metadata = { title: "TSB Studio", description: "Video production tracker for The Skilled Brains", appleWebApp: { capable: true, title: "TSB Studio", statusBarStyle: "default" } };
export const viewport: Viewport = { themeColor: "#faf6ec", viewportFit: "cover" };

export default async function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${playfair.variable} antialiased`}>
      {/* Brand fonts Clash Display and Satoshi are served by Fontshare; next/font does not carry them. */}
      <head><link rel="stylesheet" href="https://api.fontshare.com/v2/css?f[]=clash-display@500,600&f[]=satoshi@400,500,700&display=swap" /></head>
      <body>{children}<Saved flash={(await cookies()).get("tsb_ok")?.value} /></body>
    </html>
  );
}
