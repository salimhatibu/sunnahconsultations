# sunnahconsultations

Private marital counselling, live classes, recordings and books, hosted on Cloudflare.

| | |
|---|---|
| Public site | <https://sunnahconsultations.co.uk> |
| Admin | <https://admin.sunnahconsultations.co.uk>, behind Cloudflare Access |
| Built with | Next.js on Workers (OpenNext), D1, R2, RealtimeKit, Stripe, Resend, Turnstile and, optionally, Lulu |

**Status:** deployed, with Stripe in test mode and search engines kept out. Not ready for real customers yet: see [Going live](docs/SETUP.md).

## What it does

- **Counselling:** pick a time, pay, and get a private video call once it is confirmed. Declined requests are refunded in full.
- **Live classes:** free or paid, with seat limits, reminders, a live room with chat and questions, and recording.
- **Recordings:** class recordings (public, unlisted or for attendees only), and Duroos: free lessons and series, with a listening room for audio. Listening to any recording needs a free account.
- **Bookshop:** read online in a protected reader, or order a printed copy.
- **Reviews and offers:** book reviews that appear once approved, discount codes and links, and automatic offers. A book priced at £0 opens for any account without payment.
- **Admin:** bookings, classes, recordings, books, orders, promotions, reviews, earnings with CSV and PDF reports, subscribers and newsletters.

## Layout

| Path | What it is |
|---|---|
| `apps/web` | The public site |
| `apps/admin` | The admin. Also runs the scheduled jobs |
| `packages/db` | Database migrations, queries and payment logic |
| `packages/ui` | Colours, fonts, shared components and the live room |
| `packages/shared` | Dates, money, email layout and the HTML cleaner |
| `e2e` | Browser and accessibility tests |
| `docs` | [Going live](docs/SETUP.md) and [how it is built](docs/ARCHITECTURE.md) |

## Run it locally

Needs Node 22.18 or newer and pnpm 9.

    pnpm install
    cp apps/web/.dev.vars.example apps/web/.dev.vars
    cp apps/admin/.dev.vars.example apps/admin/.dev.vars
    pnpm setup:local     # creates the local database and adds the sample content
    pnpm stripe:stub     # in its own terminal: a stand-in for Stripe, so no money moves
    pnpm dev             # site on localhost:3000, admin on localhost:3001

- The admin needs no sign-in under `pnpm dev`. A production build always does.
- With the stand-in, payment forms show a demo note instead of card fields. To try the real Stripe fields, put your own Stripe **test** secret key in both `.dev.vars` files and remove `STRIPE_API_URL`. It must belong to the same Stripe account as `STRIPE_PUBLISHABLE_KEY`.
- Both apps share one local database, in `.wrangler/state`.

## Check it

    pnpm typecheck && pnpm lint && pnpm test
    pnpm test:e2e        # needs the site, the admin and the stand-in running

If Playwright's own browser is not installed, point it at yours: `CHROME=/usr/bin/chromium pnpm test:e2e`. The first run against a fresh dev server can time out while pages compile. Run it again.

The browser tests use the demo card form, so they do not cover the real Stripe fields.

## Deploy

    pnpm --filter @sc/web cf:build && pnpm --filter @sc/web exec wrangler deploy
    pnpm --filter @sc/admin cf:build && pnpm --filter @sc/admin exec wrangler deploy

If there is a new file in `packages/db/migrations`, apply it first. See [docs/SETUP.md](docs/SETUP.md#5-deploy).
