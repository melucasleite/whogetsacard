import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";

// The address book itself sits behind a sign-in and carries a noindex tag, so
// the only thing to keep crawlers away from is the sign-out endpoint.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: "/auth/" },
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}
