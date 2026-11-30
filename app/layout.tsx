import type { Metadata } from "next";
import { Playfair_Display } from "next/font/google";
import "./globals.css";

const playfair = Playfair_Display({ variable: "--font-playfair", subsets: ["latin"], weight: "700" });

export const metadata: Metadata = { title: "Production OS", description: "YouTube production tracker with quality gates" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${playfair.variable} antialiased`}>
      {/* Brand fonts Clash Display and Satoshi are served by Fontshare; next/font does not carry them. */}
      <head><link rel="stylesheet" href="https://api.fontshare.com/v2/css?f[]=clash-display@500,600&f[]=satoshi@400,500,700&display=swap" /></head>
      <body>{children}</body>
    </html>
  );
}
