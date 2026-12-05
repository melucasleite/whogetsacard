import type { Metadata } from "next";
import { figtree, fraunces } from "@/components/fonts";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL("https://mintedcards.vercel.app"),
  title: {
    default: "Mintedcards: address your holiday cards",
    template: "%s · Mintedcards",
  },
  description:
    "An address book for holiday cards. Keep everyone's address, pick who gets a card, and print the envelopes in each country's own format.",
  openGraph: {
    images: [{ url: "/screens/address-book.png", width: 2560, height: 1600 }],
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${figtree.variable} ${fraunces.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col font-sans">{children}</body>
    </html>
  );
}
