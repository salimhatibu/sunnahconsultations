# Going live

Do steps 1 to 6 for a preview on `workers.dev`, with Stripe in test mode. Take real customers only after step 8: until a sending domain exists, customers can't receive receipts, call links or password resets.

Type secrets into the `wrangler secret put` prompt. Never put them in a file that is committed, or in a chat. Run `web` commands in `apps/web` and `admin` commands in `apps/admin`.

> **Done on 30 December 2026:** steps 1, 2, 4 and 5, and the domain in step 8. The site is at <https://sunnahconsultations.co.uk> and the admin at <https://admin.sunnahconsultations.co.uk>.

## 1. Cloudflare storage

    npx wrangler d1 create sunnahconsultations --location weur
    npx wrangler r2 bucket create sunnahconsultations-media
    npx wrangler r2 bucket create sunnahconsultations-library

- Put the database id in `database_id` in **both** `wrangler.jsonc` files. Leave `preview_database_id` alone: it is what keeps the local database separate.
- Leave both buckets private. The sites serve images themselves, and book files only after checking ownership.

Create the tables and the starting settings, from `apps/web`:

    npx wrangler d1 migrations apply sunnahconsultations --remote
    npx wrangler d1 execute sunnahconsultations --remote --file=../../packages/db/seed/starter.sql

Do not load `sample.sql` on the live database. It holds made-up books and recordings.

## 2. Addresses

In both `wrangler.jsonc` files set:

- `PUBLIC_URL` to `https://sunnahconsultations.<your-subdomain>.workers.dev`
- `ADMIN_URL` to `https://sunnahconsultations-admin.<your-subdomain>.workers.dev`

Search engines are told to stay away until `ALLOW_INDEXING` is `"true"` in `apps/web/wrangler.jsonc`, and always on a `workers.dev` address.

## 3. Services

| Service | Create | Where it goes |
|---|---|---|
| Turnstile | A widget for the public address | `TURNSTILE_SITE_KEY` (web, public), `TURNSTILE_SECRET` (web, secret) |
| Stripe | Test keys first | `STRIPE_PUBLISHABLE_KEY` (web, public), `STRIPE_SECRET_KEY` (both, secret) |
| RealtimeKit | An app and an API token with *Realtime: Admin* | `RTK_APP_ID`, `RTK_API_TOKEN` (both, secret). `CF_ACCOUNT_ID` is already set in both `wrangler.jsonc` files |
| Resend | An account and API key | `RESEND_API_KEY`, `EMAIL_TEST_TO` (both, secret) |
| Lulu | Sandbox keys first | `LULU_CLIENT_KEY`, `LULU_CLIENT_SECRET` (both, secret) |
| Print links | Any long random text, such as `openssl rand -hex 32` | `PRINT_LINK_SECRET` (the **same** value in both, secret) |

RealtimeKit's webinar and group-call presets are used by default. To use your own, set `RTK_HOST_PRESET`, `RTK_VIEWER_PRESET`, `RTK_CALL_HOST_PRESET` and `RTK_CALL_GUEST_PRESET`.

Recordings need no keys. Videos are MP4 or WebM files, up to 5 GB, in the private `LIBRARY` bucket. The site checks who may watch on every request. One quality is stored, so export at 720p or 1080p for people on slower connections.

Any part left without keys says it isn't set up yet, and the rest works.

## 4. Lock for the admin

The admin refuses everyone until this is done.

1. In Zero Trust, create a self-hosted Access application for the admin's address.
2. Allow only the email addresses that should get in.
3. In `apps/admin/wrangler.jsonc` set `ACCESS_TEAM_DOMAIN` (`<team>.cloudflareaccess.com`) and `ACCESS_AUD` (the application's audience tag).

## 5. Deploy

    pnpm --filter @sc/web cf:build && pnpm --filter @sc/web exec wrangler deploy
    pnpm --filter @sc/admin cf:build && pnpm --filter @sc/admin exec wrangler deploy

## 6. Webhooks

| From | Address on the public site | Events | Secret (web) |
|---|---|---|---|
| Stripe | `/api/webhooks/stripe` | `payment_intent.succeeded`, `payment_intent.payment_failed`, `charge.refunded`, `refund.created`, `refund.updated`, `refund.failed` | `STRIPE_WEBHOOK_SECRET` |
| Lulu | `/api/webhooks/lulu` | `PRINT_JOB_STATUS_CHANGED` | `LULU_WEBHOOK_SECRET` |
| Resend | `/api/webhooks/resend` | opened, bounced, complained | `RESEND_WEBHOOK_SECRET` |

Then, in the admin: set session prices and the cancellation policy under **Settings**, weekly times under **Availability**, and add the books and classes.

## 7. Test before launch

These have not been run against the real services:

- A Stripe test card, a declined card and one that asks for 3D Secure (`4242…`, `4000 0000 0000 0002`, `4000 0025 0000 3155`), then a refund.
- A class with two browsers: camera, screen share, raised hand, questions and recording.
- A private call from a phone.
- A video upload over 200 MB.
- A Lulu sandbox order.

## 8. Your own domain

1. Attach the domain to both Workers as custom domains, and change `PUBLIC_URL` and `ADMIN_URL`.
2. Update the addresses in Turnstile, Access, Stripe, Lulu and Resend.
3. Verify the domain with Resend. Set `EMAIL_FROM` and `EMAIL_REPLY_TO`, then `EMAIL_LIVE` to `"true"` in both apps.
4. Swap Stripe's test keys and webhook secret for the live ones. When ready to print, set `LULU_ENVIRONMENT` to `production` with production keys.
5. Deploy both. Old `workers.dev` and `www` links move to the new address.
6. When the site is ready for the public, set `ALLOW_INDEXING` to `"true"` and deploy the public site.

## Good to know

- **Reading protection** deters copying but is not DRM. Pages carry the buyer's email, and refunds end access at once, but nobody can stop a photograph of a screen.
- **Lulu jobs** are sent only when an admin approves them, because each one costs money.
- **Backups:** D1 keeps 30 days of history on the paid Workers plan (`wrangler d1 time-travel`).
