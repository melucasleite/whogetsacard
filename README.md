# Who Gets a Card

An address book for the people you send holiday cards to. It prints personalized messages and envelopes, and it writes each address the way the destination country does.

**[whogetsacard.com](https://whogetsacard.com)** · free · MIT licensed · a [lucasleite.us](https://lucasleite.us) product

![The address book: 58 people, 19 cards sent, 11 countries](public/screens/address-book.png)

A card going from New York to São Paulo and one going to Brooklyn come out like this:

```
Ana e João Souza                The Cohen Family
Rua Harmonia, 445               284 Prospect Park West
Apto 82 - Vila Madalena         Apt 4B
05435-000 São Paulo - SP        Brooklyn, NY 11215
BRAZIL
```

I made it for my own holiday cards. Some of the people on my list are in the US, but a lot of my friends are from Brazil, and I think an envelope should be written the way the place it is going to writes addresses. My envelopes are 5¼ × 7¼ in, which is why that is the size it starts on.

The hosted copy is at **https://whogetsacard.com**. Anyone can make an account, it costs nothing, and each account sees its own address book and any shared projects it has joined.

## What it does

- **Home screen.** How many people you have, how many cards went out in the year you pick, and the list: 25 per page, with search, sorting, and filters for country, group and how far the card has come. Search ignores accents, so `joao` finds João.
- **Address completion.** Type a Brazilian CEP and the street, bairro, city and state fill in. For any country, type a street and pick a match. Elsewhere a postal code fills in the city and state, for the 60 or so countries [Zippopotam](https://zippopotam.us) covers.
- **Address requests.** Use Collect an address for a new person or Request updated address when editing someone. The recipient receives a one-time link to an address form in the destination country’s language when a translation is available. You can choose another supported language before creating the link. The page behind the link says it is for this year’s holiday card, who it is from and who it is for, and a link pasted into a chat previews with the sender’s name.
- **Shared address books.** Create a one-time signup link under Users. New and existing users can join as editors and switch between shared projects and their own address book. Use Invites to see when recipients accept and submit addresses or teammates join. Unused links expire after 30 days and can be revoked.
- **Excel import.** Download the template from the Import dialog, fill in one person per row, and choose the file. A spreadsheet you already keep works as well if its first row names the columns, in English, Portuguese or Spanish. Country names (`Brasil`, `USA`), full state names and ZIP codes that lost their leading zero are sorted out on the way in, and people you already have are skipped.
- **Printed, Signed, Sent.** Track each step independently for each recipient and year. Filter by progress, assign a signer, and print personalized messages separately from envelopes.
- **Groups.** Family, Friends, Work, whatever you like. Optional, and a person can be in several.
- **Select all means all.** It selects everyone who matches the current filters across every page. Select not printed does the same for everyone with no envelope printed and no card sent that year, and Select not sent for everyone still waiting on a card.
- **A year at a time.** Cards are counted per calendar year. Pick a past year to see, or fix, who got a card then.
- **Personal messages.** Choose Write beside a name, or select several people and use Compose to work through them with Save & next. Messages belong to the selected year and are visible to editors of a shared address book. Use the message filter to find cards left to write. Select with messages picks everyone with a saved message across matching pages.
- **Message printing.** Print messages previews one card per saved message in envelope order. People without messages are listed separately so you can write for them or skip them. Only the text you wrote goes on paper, including any greeting and signature you add. The default is a landscape 5 × 7 in card. Adjust the size, orientation and lettering, then print or download a PDF. Printing messages leaves the envelope and sent ticks alone.
- **Envelope printing.** Pick people, press Print envelopes, and the browser's print dialog opens with one page per envelope. The size starts at 5¼ × 7¼ in (an A7 envelope, the one a 5 × 7 card goes in); the print screen has A6, A2, A9, #10, C6, DL and C5 as well, or any two sides in inches or millimetres. Three letterings, and your own name and address in the top left corner if you fill in Sent from under Settings. Only the name gets the decorative face. The address lines stay in a plain text face with lining figures, so a ZIP code reads as a ZIP code. Download PDF gives the same envelopes as a file, one page each at the envelope's size, for when the print dialog will not take the paper size.

![The print screen: 14 envelopes, the sent-from address, the envelope size and lettering pickers, and an envelope to São Paulo that ends with BRAZIL](public/screens/print.png)

## Address formats

| Country | What changes                                                                                                        |
| ------- | ------------------------------------------------------------------------------------------------------------------- |
| US      | `City, ST ZIP` on the last line.                                                                                    |
| Brazil  | Complement next to the bairro, CEP in front of the city: `05435-000 São Paulo - SP`.                                |
| Spain   | Postal code first, province in brackets when it differs from the city: `28200 San Lorenzo de El Escorial (Madrid)`. |
| Japan   | In Japanese: `〒`, prefecture down to the block, name last with 様. In romaji the order reverses.                   |

Those four are hand-tuned in [`lib/address/rules.ts`](lib/address/rules.ts). The other 248 countries and territories use the format strings from Google's [libaddressinput](https://github.com/google/libaddressinput), the dataset behind Chrome's and Android's address forms.

You tell the app which country you mail from. A card that leaves it gets the destination country in capitals on the last line.

The formatter has no dependencies and is covered by tests:

```ts
import { formatAddress } from "@/lib/address/format";

formatAddress(
  {
    name: "Lucía Fernández",
    country: "ES",
    line1: "Calle de Fuencarral, 78",
    line2: "3º B",
    neighborhood: "",
    city: "Madrid",
    region: "M",
    postal_code: "28004",
  },
  "US", // mailed from
);
// ["Lucía Fernández", "Calle de Fuencarral, 78", "3º B", "28004 Madrid", "SPAIN"]
```

## Run your own copy

You need Node 20.9 or newer, Yarn, and a [Supabase](https://supabase.com) project (the free plan is enough).

1. In the Supabase dashboard, under **Authentication > Sign In / Providers > Email**, turn **Confirm email** off. Supabase's built-in mailer only sends a couple of emails an hour, so with confirmation on, new accounts wait for a message that may not come. (If you have your own SMTP server, set that up and leave it on.)

2. Get the code and point it at your project:

   ```bash
   git clone https://github.com/melucasleite/whogetsacard.git
   cd whogetsacard
   yarn
   cp .env.example .env.local        # then paste in your project's URL and publishable key
   yarn supabase login
   yarn supabase link --project-ref <your-project-ref>
   yarn supabase db push             # creates the tables, policies and functions
   yarn dev
   ```

3. Open http://localhost:3000 and create an account.

To deploy, import the repository into [Vercel](https://vercel.com/new) and add the two `NEXT_PUBLIC_SUPABASE_*` variables. Vercel's Supabase integration sets them for you.

## Tests and data

`yarn test` runs the tests for the address formatter, the spreadsheet import, the address request page and the PDF writer. [`supabase/tests/project_invites.sql`](supabase/tests/project_invites.sql) checks the sharing and invite rules in the database; run it with `psql` against a database that has every migration. `yarn address-data` downloads libaddressinput again and rewrites `lib/address/rules.json`; run it when a country changes its format. `yarn import-template` rewrites `public/whogetsacard-template.xlsx` from the columns in `scripts/build-import-template.mjs`. The rest (`dev`, `build`, `lint`, `typecheck`, `format`) do what they say.

## How it is built

- **Next.js 16** (App Router, Server Actions) with TypeScript and Tailwind CSS 4.
- **Supabase** for Postgres and Auth. Every table has row-level security: a row belongs to one address book, and only its owner and the editors they invited can read or write it. The join tables use composite foreign keys so one address book cannot point at another's rows. Invite links and team membership sit in a schema the API cannot reach, behind SQL functions. The schema is in [`supabase/migrations`](supabase/migrations).
- **No API keys for address completion.** The browser calls [Photon](https://photon.komoot.io) (street search on OpenStreetMap data), [ViaCEP](https://viacep.com.br) (Brazil) and [Zippopotam](https://zippopotam.us) (postal codes) directly.
- **Printing is CSS.** An `@page` rule sets the paper to the envelope size and each envelope is one page. The envelope is sized in real inches on screen too, so the preview is the print.
- **The PDF is made in the browser.** The lettering is drawn again on a canvas where the page laid it out, at 600 dpi, and [`lib/pdf.ts`](lib/pdf.ts) writes the pages as greyscale images. No PDF library and no server. The text in it cannot be selected.

```
app/people/          the address book: list, filters, add and edit, bulk actions, users and invites
app/print/           envelope and message previews, the print dialog and the PDF
app/invite/          the pages behind an address request link and a team signup link
lib/address/         country rules, the formatter, address lookup, tests
lib/invites/         the address request form's fields and its 21 translations
lib/import.ts        reads a spreadsheet into people
lib/people.ts        list queries and URL filters
supabase/migrations/ tables, row-level security, SQL functions
```

## Limits

- On envelopes much smaller or larger than A7 the lettering scales, but only between 80% and 120%, so a long address can wrap on a small one.
- No password reset email. Sign-in is email and password, and the hosted copy has no mail server.
- Cards are counted per calendar year. One sent in early January counts toward the new year unless you switch the year back first.
- Import reads `.xlsx` only. Save an old `.xls` or a CSV as `.xlsx` first.
- An account holds up to 5,000 people.
- Photon and ViaCEP are free public services. If one is down, type the address in by hand.

## License

[MIT](LICENSE). The address rules in `lib/address/rules.json` come from libaddressinput (CC-BY 4.0). Street suggestions are © OpenStreetMap contributors.

## Card signing and message printing

Apply `20261219000000_card_details.sql` with the other migrations **before** deploying the application. Existing Printed and Sent flags are preserved. Signed starts unchecked because a historical signature is unknown.

Open a recipient to choose Lucas, Mikaela or enter a reusable signer, and write a message for the selected year. The Printed, Signed and Sent switches are independent. Print messages opens a preview with a separate page for each nonblank message. Choose the same paper size in the preview and browser print dialog. Only the message prints. Names, signer labels, addresses and private notes stay out of that job.

Selections stay in the tab for each user, project and year. The header checkbox affects the visible page. Select all adds all matches across pages. Clear removes the entire selection.

### Local integration and browser tests

Use Node 24 and Poppler (`pdftotext`), then run `yarn install --frozen-lockfile` and `npm ci --prefix tests`. The browser tests run a local production build against an isolated Supabase HTTP fixture backed by PGlite. The fixture simulates authentication and the subset of PostgREST routes used by the tests. Database tests run the migrations, SQL functions and access policies directly. No hosted keys are needed.

```sh
export NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54888
export NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=test
yarn lint && yarn next typegen && yarn typecheck && yarn test
node --test tests/cards.test.mjs
yarn build
tests/node_modules/.bin/playwright install chromium --only-shell
tests/node_modules/.bin/playwright test -c tests/playwright.config.mjs
```
