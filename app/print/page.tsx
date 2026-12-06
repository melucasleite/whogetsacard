import type { Metadata } from "next";
import { envelopeFonts } from "@/components/fonts";
import PrintView from "./PrintView";

export const metadata: Metadata = {
  title: "Print envelopes",
  robots: { index: false, follow: false },
};

export default function PrintPage() {
  return (
    <main className={`flex-1 ${envelopeFonts}`}>
      <PrintView />
    </main>
  );
}
