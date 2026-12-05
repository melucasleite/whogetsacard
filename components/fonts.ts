import {
  Cormorant_Garamond,
  EB_Garamond,
  Figtree,
  Fraunces,
  Great_Vibes,
  Jost,
} from "next/font/google";

// App faces.
export const figtree = Figtree({
  variable: "--font-figtree",
  subsets: ["latin", "latin-ext"],
});
export const fraunces = Fraunces({
  variable: "--font-fraunces",
  subsets: ["latin", "latin-ext"],
  axes: ["opsz", "SOFT"],
});

// Envelope faces. latin-ext covers Portuguese, Spanish and most of Europe.
const cormorant = Cormorant_Garamond({
  variable: "--font-cormorant",
  subsets: ["latin", "latin-ext"],
  weight: ["500", "600"],
});
const garamond = EB_Garamond({
  variable: "--font-garamond",
  subsets: ["latin", "latin-ext"],
});
const script = Great_Vibes({
  variable: "--font-script",
  subsets: ["latin", "latin-ext"],
  weight: "400",
});
const jost = Jost({
  variable: "--font-jost",
  subsets: ["latin", "latin-ext"],
});

/** Put this on any element that contains an <Envelope>. */
export const envelopeFonts = [cormorant, garamond, script, jost]
  .map((font) => font.variable)
  .join(" ");
