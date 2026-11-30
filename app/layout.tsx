import type { Metadata, Viewport } from "next";
import { Playfair_Display } from "next/font/google";
import "./globals.css";

const playfair = Playfair_Display({ variable: "--font-playfair", subsets: ["latin"], weight: "700" });

export const metadata: Metadata = { title: "TSB Studio", description: "Video production tracker for The Skilled Brains", appleWebApp: { capable: true, title: "TSB Studio", statusBarStyle: "default" } };
export const viewport: Viewport = { themeColor: "#faf6ec", viewportFit: "cover" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${playfair.variable} antialiased`}>
      {/* Brand fonts Clash Display and Satoshi are served by Fontshare; next/font does not carry them. */}
      <head><link rel="stylesheet" href="https://api.fontshare.com/v2/css?f[]=clash-display@500,600&f[]=satoshi@400,500,700&display=swap" /></head>
      <body>{children}</body>
    </html>
  );
}
