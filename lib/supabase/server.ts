import { createServerClient } from "@supabase/ssr";
import { io } from "next/cache";
import { cookies } from "next/headers";
import type { Database } from "@/lib/db/types";
import { supabasePublishableKey, supabaseUrl } from "./env";

/**
 * Cookie-based client for Server Components, Route Handlers and Server
 * Actions. It carries the signed-in user's token, so every query runs under
 * row-level security as that user. Create one per request.
 */
export async function createClient() {
  const cookieStore = await cookies();
  // The auth client checks token expiry against the clock. With partial
  // prefetching cookies() can resolve during a runtime prerender, where a
  // clock read is an error, so leave the prerender here: everything behind
  // this client is per-request data anyway.
  await io();

  return createServerClient<Database>(supabaseUrl(), supabasePublishableKey(), {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, options),
          );
        } catch {
          // Called from a Server Component, which can't write cookies.
          // The proxy refreshes the session, so this is safe to ignore.
        }
      },
    },
  });
}

export type SessionUser = { id: string; email: string | null };

/** Verified user from the session JWT (getClaims), or null when signed out. */
export async function getUser(): Promise<SessionUser | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  if (error || !data?.claims?.sub) return null;
  const email =
    typeof data.claims.email === "string" ? data.claims.email : null;
  return { id: data.claims.sub, email };
}
