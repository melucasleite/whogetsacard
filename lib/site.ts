/** Where the site lives. Canonical links, the sitemap and share previews use it. */
export const SITE_URL = "https://whogetsacard.com";

export const SITE_NAME = "Who Gets a Card";

export const SITE_TITLE =
  "Who Gets a Card: holiday card address book and envelope printing";

export const SITE_DESCRIPTION =
  "A free address book for holiday cards. Keep everyone's address, tick who gets a card this year, and print the envelopes in each country's own address format.";

/** What a shared link shows. A page that adds to it has to spread it first. */
export const OPEN_GRAPH = {
  type: "website",
  siteName: SITE_NAME,
  locale: "en_US",
  title: SITE_TITLE,
  description: SITE_DESCRIPTION,
} as const;
