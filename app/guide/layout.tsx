import { Caveat } from "next/font/google";
import "./guide.css";

// The handwritten lines on the cards. Only these pages load it.
const hand = Caveat({ variable: "--font-hand", subsets: ["latin"], weight: "600" });

export default function GuideLayout({ children }: LayoutProps<"/guide">) {
  return <div className={hand.variable}>{children}</div>;
}
