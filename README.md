# sunnahconsultations

Private marital counselling, live classes, recordings and books, hosted on Cloudflare.

| Path | What it is |
|---|---|
| `apps/web` | The public site (Next.js on Workers through OpenNext) |
| `apps/admin` | The admin, locked behind Cloudflare Access. Also runs the scheduled jobs |
| `packages/db` | Database migrations, queries and payment logic |
| `packages/ui` | Colours, fonts, shared components and the live room |
| `packages/shared` | Dates, money, email layout and the HTML cleaner |

## Run it locally

Needs Node 24 and pnpm 9.

    pnpm install
    cp apps/web/.dev.vars.example apps/web/.dev.vars
    cp apps/admin/.dev.vars.example apps/admin/.dev.vars
    pnpm setup:local     # creates the local database and adds the sample content
    pnpm stripe:stub     # in its own terminal: a stand-in for Stripe, so no money moves
    pnpm dev             # site on localhost:3000, admin on localhost:3001

## Check it

    pnpm typecheck && pnpm lint && pnpm test
    pnpm test:e2e        # needs the site, the admin and the stand-in running

Going live is covered in [docs/SETUP.md](docs/SETUP.md).
