import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { supabasePublishableKey, supabaseUrl } from "@/lib/supabase/env";

const SIGNED_IN_ONLY = ["/people", "/print"];

/**
 * Refreshes the Supabase session cookie on every matched request so Server
 * Components (which can't write cookies) always see a fresh token, and sends
 * signed-out visitors to /login. The pages and Server Actions check the user
 * again themselves; this redirect is only the fast path.
 */
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient(supabaseUrl(), supabasePublishableKey(), {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        cookiesToSet.forEach(({ name, value }) =>
          request.cookies.set(name, value),
        );
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, options),
        );
        // Cache headers that keep CDNs from serving one user's cookies to another.
        Object.entries(headers ?? {}).forEach(([key, value]) =>
          response.headers.set(key, value),
        );
      },
    },
  });

  // Don't put code between client creation and getClaims(): it refreshes the token.
  const { data } = await supabase.auth.getClaims();
  const signedIn = Boolean(data?.claims?.sub);
  const { pathname } = request.nextUrl;

  const redirectTo = (path: string) => {
    const redirect = NextResponse.redirect(new URL(path, request.url));
    response.cookies.getAll().forEach((c) => redirect.cookies.set(c));
    return redirect;
  };

  if (!signedIn && SIGNED_IN_ONLY.some((p) => pathname.startsWith(p))) {
    return redirectTo("/login");
  }
  if (signedIn && pathname === "/login") return redirectTo("/people");

  return response;
}

export const config = {
  matcher: ["/people/:path*", "/print/:path*", "/login", "/invite/team/:path*"],
};
