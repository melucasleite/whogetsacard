"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";

type Mode = "signin" | "signup";

const COPY: Record<Mode, { title: string; submit: string; busy: string }> = {
  signin: { title: "Welcome back", submit: "Sign in", busy: "Signing in…" },
  signup: {
    title: "Start your address book",
    submit: "Create account",
    busy: "Creating…",
  },
};

function friendly(message: string): string {
  if (/invalid login credentials/i.test(message)) {
    return "That email and password don't match an account.";
  }
  if (/already registered/i.test(message)) {
    return "That email already has an account. Sign in instead.";
  }
  return message;
}

export default function LoginForm({
  teamInvite = false,
}: {
  teamInvite?: boolean;
}) {
  const router = useRouter();
  // The landing page links here with ?new=1 for people without an account.
  const isNew = useSearchParams().has("new");
  const [mode, setMode] = useState<Mode>(
    isNew || teamInvite ? "signup" : "signin",
  );
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const auth = createClient().auth;
    const credentials = { email: email.trim(), password };
    const { data, error } =
      mode === "signin"
        ? await auth.signInWithPassword(credentials)
        : await auth.signUp(credentials);
    if (error) {
      setError(friendly(error.message));
      setBusy(false);
      return;
    }
    if (!data.session) {
      // Sign-up on a project that still asks for email confirmation.
      setError("Check your inbox to confirm your email, then sign in.");
      setMode("signin");
      setBusy(false);
      return;
    }
    if (!teamInvite) router.replace("/people");
    router.refresh();
  }

  const copy = COPY[mode];

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      {teamInvite ? null : (
        <h1 className="font-display text-2xl font-semibold tracking-tight">
          {copy.title}
        </h1>
      )}
      <label className="flex flex-col gap-1.5 text-sm font-medium">
        Email
        <input
          type="email"
          name="email"
          required
          autoComplete="email"
          inputMode="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="field"
        />
      </label>
      <label className="flex flex-col gap-1.5 text-sm font-medium">
        Password
        <input
          type="password"
          name="password"
          required
          minLength={8}
          autoComplete={mode === "signin" ? "current-password" : "new-password"}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="field"
        />
        {mode === "signup" ? (
          <span className="font-normal text-muted">At least 8 characters.</span>
        ) : null}
      </label>
      {error ? (
        <p className="text-sm text-bad" role="alert">
          {error}
        </p>
      ) : null}
      <button type="submit" disabled={busy} className="btn btn-primary mt-1">
        {busy ? copy.busy : copy.submit}
      </button>
      <p className="text-center text-sm text-muted">
        {mode === "signin" ? "New here?" : "Already have an account?"}{" "}
        <button
          type="button"
          onClick={() => {
            setMode(mode === "signin" ? "signup" : "signin");
            setError("");
          }}
          className="font-semibold text-blue underline-offset-4 hover:underline"
        >
          {mode === "signin" ? "Create an account" : "Sign in"}
        </button>
      </p>
    </form>
  );
}
