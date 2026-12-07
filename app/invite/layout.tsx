import type { Metadata } from "next";
import Logo from "@/components/Logo";
import MakerCredit from "@/components/MakerCredit";

export const metadata: Metadata = {
  title: "Invitation",
  robots: { index: false, follow: false },
};

export default function InviteLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <main className="flex flex-1 flex-col items-center px-5 pt-[7vh] pb-14">
      <Logo size={32} />
      <div className="mt-8 w-full max-w-lg rounded-card border border-line bg-surface p-6 shadow-paper sm:p-8">
        {children}
      </div>
      <MakerCredit className="mt-6" />
    </main>
  );
}
