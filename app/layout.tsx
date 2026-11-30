import type { Metadata } from "next";
import { Geist } from "next/font/google";
import "./globals.css";

const geist = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });

// Every page reads the signed-in user's own data, so none can be prerendered.
export const instant = false;

export const metadata: Metadata = { title: "Production OS", description: "YouTube production tracker with quality gates" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${geist.variable} antialiased`}>
      <body>{children}</body>
    </html>
  );
}
