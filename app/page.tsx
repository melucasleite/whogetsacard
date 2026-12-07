import type { Metadata } from "next";
import Image, { type StaticImageData } from "next/image";
import Link from "next/link";
import Envelope from "@/components/Envelope";
import { envelopeFonts } from "@/components/fonts";
import Logo from "@/components/Logo";
import MakerCredit from "@/components/MakerCredit";
import {
  formatAddress,
  formatEnvelope,
  type Address,
} from "@/lib/address/format";
import { OPEN_GRAPH, SITE_DESCRIPTION, SITE_NAME, SITE_URL } from "@/lib/site";
import addPersonShot from "@/public/screens/add-person.png";
import printShot from "@/public/screens/print.png";
import selectShot from "@/public/screens/select-and-print.png";

export const metadata: Metadata = {
  alternates: { canonical: "/" },
  openGraph: { ...OPEN_GRAPH, url: "/" },
};

const GITHUB = "https://github.com/melucasleite/whogetsacard";
// TODO(owner): swap in an email address here if you would rather get mail
// than GitHub issues.
const CONTACT = `${GITHUB}/issues/new`;
const START = "/login?new=1";

const empty = { line2: "", neighborhood: "", region: "" };

// The sample people below are made up. Everything rendered from them goes
// through the same formatter the app prints with.
const COHENS: Address = {
  ...empty,
  name: "The Cohen Family",
  country: "US",
  line1: "284 Prospect Park West",
  line2: "Apt 4B",
  city: "Brooklyn",
  region: "NY",
  postal_code: "11215",
};
const SOUZAS: Address = {
  ...empty,
  name: "Ana e João Souza",
  country: "BR",
  line1: "Rua Harmonia, 445",
  line2: "Apto 82",
  neighborhood: "Vila Madalena",
  city: "São Paulo",
  region: "SP",
  postal_code: "05435-000",
};
const AGUIRRES: Address = {
  ...empty,
  name: "Familia Aguirre",
  country: "ES",
  line1: "Calle Floridablanca, 5",
  line2: "4º izq.",
  city: "San Lorenzo de El Escorial",
  region: "M",
  postal_code: "28200",
};
const SATO: Address = {
  ...empty,
  name: "佐藤 健一",
  country: "JP",
  line1: "中京区河原町通三条上る",
  city: "京都市",
  region: "京都府",
  postal_code: "604-8004",
};

const FORMATS: { person: Address; country: string; note: string }[] = [
  {
    person: COHENS,
    country: "United States",
    note: "City, state and ZIP share the last line. No country: it isn't leaving.",
  },
  {
    person: SOUZAS,
    country: "Brazil",
    note: "The complement sits next to the bairro and the CEP goes in front of the city, the way Correios asks.",
  },
  {
    person: AGUIRRES,
    country: "Spain",
    note: "Postal code first. The province goes in brackets, and only when it isn't the city's own name.",
  },
  {
    person: SATO,
    country: "Japan",
    note: "Postal mark, then prefecture down to the block, the name last with 様. Type it in romaji and the order flips.",
  },
];

const STEPS: {
  title: string;
  body: string;
  shot: StaticImageData;
  alt: string;
  /** A portrait crop, shown narrower than the wide screenshots. */
  narrow?: boolean;
}[] = [
  {
    title: "Type a CEP and the street shows up",
    body: "A Brazilian CEP fills in the street, the bairro, the city and the state. For any other country, type the street and pick the match. If the list already lives in a spreadsheet, import the Excel file instead.",
    shot: addPersonShot,
    alt: "Screenshot of the add-person form: the CEP 22041-001 has filled in Avenida Atlântica, Copacabana, Rio de Janeiro, RJ.",
    narrow: true,
  },
  {
    title: "Tick who gets a card this year",
    body: "Filter by country or group, or search: joao finds João. Select all takes every match on every page, not just the 25 on screen.",
    shot: selectShot,
    alt: "Screenshot of the address book filtered to Brazil, all 14 people selected, with the Print envelopes button.",
  },
  {
    title: "Print onto the envelopes",
    body: "One envelope per page: 5¼ × 7¼ inches to start with, or another size from the list, or your own. Pick Garamond, a script name over a serif address, or a spaced sans. The street and postal code stay in a plain face the mail carrier can read.",
    shot: printShot,
    alt: "Screenshot of the print screen: 14 envelopes, the sent-from address, the envelope size and lettering pickers, and an envelope to São Paulo that ends with BRAZIL.",
  },
];

// What the page is, in the vocabulary search engines read (schema.org).
const STRUCTURED_DATA = {
  "@context": "https://schema.org",
  "@type": "WebApplication",
  name: SITE_NAME,
  url: SITE_URL,
  description: SITE_DESCRIPTION,
  applicationCategory: "UtilitiesApplication",
  operatingSystem: "Any",
  browserRequirements: "Requires JavaScript",
  isAccessibleForFree: true,
  offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
  featureList: [
    "Address book for holiday cards with groups, search and filters",
    "Envelope printing in the destination country's address format",
    "Address completion from a Brazilian CEP or a street search",
    "Import from an Excel spreadsheet",
    "Envelope sizes A7, A6, A2, A9, #10, C6, DL, C5 or custom",
  ],
  screenshot: `${SITE_URL}/screens/address-book.png`,
  license: "https://opensource.org/license/mit",
  sameAs: [GITHUB],
};

export default function Home() {
  return (
    <div className={`flex flex-1 flex-col ${envelopeFonts}`}>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(STRUCTURED_DATA).replace(/</g, "\\u003c"),
        }}
      />
      <header className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between px-5 sm:px-8">
        <Logo />
        <nav className="flex items-center gap-6 text-sm font-medium text-muted">
          <a href={GITHUB} className="transition-colors hover:text-ink">
            GitHub
          </a>
          <Link href="/login" className="transition-colors hover:text-ink">
            Sign in
          </Link>
        </nav>
      </header>

      <main className="flex-1">
        <section className="mx-auto grid w-full max-w-6xl items-center gap-x-10 gap-y-9 px-5 pt-5 pb-9 sm:px-8 lg:grid-cols-[1.05fr_1fr] lg:pt-14 lg:pb-24">
          <div>
            <h1 className="font-display text-[2.3rem] leading-[1.08] font-semibold tracking-tight text-balance sm:text-6xl">
              Print your holiday card envelopes the way each country writes
              addresses.
            </h1>
            <p className="mt-5 max-w-xl text-lg leading-relaxed text-muted">
              Keep everyone&apos;s address in one list, tick who gets a card
              this year, and print: CEP before the city for São Paulo, ZIP last
              for Brooklyn.
            </p>
            <div className="mt-7 flex flex-wrap items-center gap-x-5 gap-y-3">
              <Link
                href={START}
                className="btn btn-primary h-12 px-6 text-base"
              >
                Start your address book
              </Link>
              <p className="max-w-64 text-sm leading-snug text-muted">
                Free and private. Share your address book by invitation.
              </p>
            </div>
          </div>

          <div
            aria-label="Two addressed envelopes, one to Brooklyn and one to São Paulo"
            role="img"
            className="relative mx-auto h-[330px] w-[330px] sm:h-[520px] sm:w-[520px]"
          >
            <HeroEnvelope person={COHENS} className="top-0 left-0 -rotate-3" />
            <HeroEnvelope
              person={SOUZAS}
              className="right-0 bottom-0 rotate-2"
            />
          </div>
        </section>

        <section className="mx-auto flex w-full max-w-6xl flex-col gap-9 px-5 sm:px-8 lg:gap-20">
          {STEPS.map((step, i) => (
            <div
              key={step.title}
              className={`grid items-center gap-x-12 gap-y-5 ${
                i % 2
                  ? "lg:grid-cols-[1.45fr_1fr]"
                  : "lg:grid-cols-[1fr_1.45fr]"
              }`}
            >
              <div className={i % 2 ? "lg:order-2" : ""}>
                <h2 className="font-display text-[1.7rem] leading-tight font-semibold tracking-tight text-balance sm:text-3xl">
                  <span className="mr-2.5 text-gold">{i + 1}</span>
                  {step.title}
                </h2>
                <p className="mt-3 text-lg leading-relaxed text-muted">
                  {step.body}
                </p>
              </div>
              <Image
                src={step.shot}
                alt={step.alt}
                placeholder="blur"
                sizes={
                  step.narrow
                    ? "(min-width: 640px) 448px, 100vw"
                    : "(min-width: 1152px) 640px, 100vw"
                }
                className={`h-auto w-full rounded-card border border-line shadow-paper ${
                  step.narrow
                    ? "aspect-video object-cover object-top sm:aspect-auto sm:max-w-md sm:justify-self-center"
                    : ""
                }`}
              />
            </div>
          ))}
        </section>

        <section className="mx-auto mt-10 w-full max-w-6xl px-5 sm:px-8 lg:mt-28">
          <h2 className="max-w-2xl font-display text-[1.7rem] leading-tight font-semibold tracking-tight text-balance sm:text-4xl">
            How the US, Brazil, Spain and Japan write an address
          </h2>
          <p className="mt-3 max-w-2xl text-lg leading-relaxed text-muted">
            Mailed from the US, so the three that cross a border end with the
            country in capitals. The other 248 countries and territories follow{" "}
            <a
              href="https://github.com/google/libaddressinput"
              className="text-ink underline underline-offset-4"
            >
              libaddressinput
            </a>
            , the rules behind Chrome&apos;s address forms.
          </p>
          {/* A sideways strip on a phone, a row of four on a desktop. */}
          <div className="-mx-5 mt-7 flex snap-x snap-mandatory gap-4 overflow-x-auto px-5 pb-3 sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0 lg:mt-10 lg:grid-cols-4">
            {FORMATS.map(({ person, country, note }) => (
              <figure
                key={country}
                className="flex w-[78%] shrink-0 snap-start flex-col rounded-card border border-line bg-surface p-5 sm:w-auto sm:p-6"
              >
                <figcaption className="text-sm font-semibold text-blue">
                  {country}
                </figcaption>
                <address className="mt-3 text-[15px] leading-relaxed not-italic">
                  {formatAddress(person, "US").map((line) => (
                    <span key={line} className="block">
                      {line}
                    </span>
                  ))}
                </address>
                <p className="mt-4 border-t border-line pt-3 text-sm leading-relaxed text-muted">
                  {note}
                </p>
              </figure>
            ))}
          </div>
        </section>

        <section className="mx-auto mt-8 mb-9 grid w-full max-w-6xl items-start gap-x-16 gap-y-6 px-5 sm:px-8 lg:mt-28 lg:mb-24 lg:grid-cols-[1fr_1.1fr]">
          <h2 className="font-display text-[1.7rem] leading-tight font-semibold tracking-tight text-balance sm:text-4xl">
            Why I made it
          </h2>
          <div>
            <p className="text-lg leading-relaxed text-muted">
              I&apos;m Lucas, and I made Who Gets a Card for my own holiday
              cards. Some of the people on my list live in the US, but a lot of
              my friends are from Brazil, and I think an envelope should be
              written the way the place it&apos;s going to writes addresses. If
              one of yours comes out wrong,{" "}
              <a
                href={CONTACT}
                className="text-ink underline underline-offset-4"
              >
                write to me on GitHub
              </a>
              .
            </p>
            <Link
              href={START}
              className="btn btn-primary mt-6 h-12 px-6 text-base"
            >
              Start your address book
            </Link>
          </div>
        </section>
      </main>

      <footer className="border-t border-line">
        <div className="mx-auto flex w-full max-w-6xl flex-wrap items-baseline justify-between gap-x-8 gap-y-2 px-5 py-6 sm:px-8">
          <p className="text-sm leading-relaxed text-muted">
            <a
              href={GITHUB}
              className="font-medium text-ink underline-offset-4 hover:underline"
            >
              MIT licensed, code on GitHub
            </a>
            . Street search by Photon on OpenStreetMap data, CEP lookup by
            ViaCEP.
          </p>
          <MakerCredit />
        </div>
      </footer>
    </div>
  );
}

function HeroEnvelope({
  person,
  className,
}: {
  person: Address;
  className: string;
}) {
  return (
    <div className={`absolute ${className}`}>
      <Envelope
        lines={formatEnvelope(person, "US")}
        style="classic"
        className="rounded-[10px] border border-line shadow-paper [zoom:0.38] sm:[zoom:0.6]"
      />
    </div>
  );
}
