import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import Logo from "@/components/Logo";
import LoginForm from "./LoginForm";

// A sign-in form is no use as a search result.
export const metadata: Metadata = {
  title: "Sign in",
  robots: { index: false, follow: true },
};

export default function LoginPage() {
  return (
    <main className="flex flex-1 flex-col items-center px-5 pt-[10vh] pb-16">
      <Link href="/" aria-label="Who Gets a Card home">
        <Logo size={32} />
      </Link>
      <div className="mt-10 w-full max-w-sm rounded-card border border-line bg-surface p-7 shadow-paper">
        <Suspense fallback={<div className="h-80" aria-hidden />}>
          <LoginForm />
        </Suspense>
      </div>
      <p className="mt-6 max-w-sm text-center text-sm leading-relaxed text-muted">
        Free, no card needed. Your address book is private unless you invite
        others.
      </p>
    </main>
  );
}
