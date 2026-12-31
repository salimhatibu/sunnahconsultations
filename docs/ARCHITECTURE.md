# How it is built

A description of the system as it is, why it is shaped this way, and what to change as it grows.

## What it has to do

| Area | Needs |
|---|---|
| Counselling | Book a time, pay, have it confirmed or refunded, meet on a private video call that is never recorded |
| Live classes | Free or paid places with a seat limit, a live room, reminders, optional recording |
| Recordings | Upload or record a class, and control who may watch. An account is needed to watch or listen |
| Duroos | Free video and audio lessons, on their own or in series. Listening progress stays in the listener's browser |
| Bookshop | Read online or receive a printed copy, from own stock or printed by Lulu |
| Admin | One place for bookings, classes, books, orders, earnings and email |

**Also required:** no card details on our servers, no double booking or overselling of seats, and very little to run day to day.

**Assumed scale:** one teacher, tens of bookings a week, classes of up to a few hundred people, a catalogue of tens of books.

## The parts

```
 Visitors                                        Admin
    |                                              |
    v                                              v
+-------------------------+        Cloudflare Access (sign-in)
| sunnahconsultations     |                        |
| public site Worker      |                        v
| Next.js through OpenNext|          +----------------------------+
+-----------+-------------+          | sunnahconsultations-admin  |
            |                        | admin Worker               |
            |                        | + cron, every minute       |
            |                        +-------------+--------------+
            |                                      |
            +------------------+-------------------+
                               |
        +----------------------+-----------------------+
        |                      |                       |
   D1 database          R2 MEDIA bucket        R2 LIBRARY bucket
   all records          public images          books and class videos

 Outside services: Stripe (payments), RealtimeKit (live video),
 Resend (email), Turnstile (bot check), Lulu (printing, optional)
```

| Path | Holds |
|---|---|
| `apps/web` | Pages, form actions, webhooks, and the routes that hand out private files |
| `apps/admin` | Admin pages and actions, uploads, and the scheduled jobs |
| `packages/db` | Migrations, every query, and the rules for money, seats and email |
| `packages/ui` | Design tokens, shared components and the live room |
| `packages/shared` | Dates and time zones, money, the email layout and the HTML cleaner |

Both Workers talk to the database directly. There is no separate API service. The rules live in `packages/db`, so the two apps cannot disagree and the rules can be tested without a browser.

## How the main flows work

### Paying

1. The server works out the amount from the database and writes a `payment` row.
2. It asks Stripe for a payment intent. The browser sends the card straight to Stripe.
3. The Stripe webhook and the page the buyer returns to both call `settleIntent`, in either order.
4. `settleIntent` reads the intent back from Stripe, checks the amount and currency, then creates the order, booking or seat in one batch.
5. If what was bought is no longer there, the same batch marks a refund as due. A scheduled job retries refunds Stripe has not accepted.

The same bag sent again reuses its payment, and an online book paid for twice is refunded.

A repeated webhook changes nothing: event ids are recorded, and a second order for one payment is refused by the database.

### Not selling the same thing twice

- A counselling time is claimed with one conditional `INSERT`. An unpaid hold lasts 15 minutes.
- A class seat is taken the same way, against the seat limit.
- If money arrives after a hold has gone to someone else, it is refunded.

### Email

Every message is written to `email_log` first, with a `dedupe_key` so one event sends one email. It is sent just after the reply, and the scheduled job picks up anything left. A message is claimed before sending, so two runs cannot send it twice. A failed send waits longer each time, up to an hour: a message Resend refuses is given up after five tries, and one held back by an outage or rate limit after a day. With `EMAIL_LIVE` off, messages are kept and marked `logged`.

### Private files

Book PDFs and videos are in a private bucket. Each request checks ownership or attendance again, so a refund ends access at once. Videos are sent in slices of up to 8 MB. Print files are reached through signed links that expire after a week.

### Scheduled jobs

One cron trigger runs these in turn, and a failure in one does not stop the others: release unpaid holds, retry refunds, send reminders, send "live now" alerts, ask for book reviews, announce new classes, send newsletters in batches, clear old rate limits, copy finished class recordings into storage, check print jobs, and send queued email.

## Data

| Group | Tables |
|---|---|
| Accounts | `customer`, `customer_session`, `email_token` |
| Shop | `book`, `shipping_zone`, `cart`, `cart_item`, `customer_order`, `order_item`, `print_job`, `reading_progress` |
| Money | `payment`, `refund`, `webhook_event` |
| Counselling | `availability_rule`, `availability_block`, `booking` |
| Classes and video | `live_class`, `class_registration`, `class_question`, `recording`, `recording_chapter`, `series` |
| Offers and reviews | `promotion`, `review`, `book_grant` (a book given by a discount worth the whole price) |
| Email and site | `subscriber`, `campaign`, `email_log`, `faq`, `setting`, `audit_log`, `rate_limit` |

Money is whole pence. Times are stored in UTC, and availability is set in UK time, so summer time moves the clock and not the appointment.

## Addresses other services use

| Address on the public site | For |
|---|---|
| `POST /api/webhooks/stripe`, `/lulu`, `/resend` | Signed callbacks |
| `POST /api/unsubscribe` | One-click unsubscribe from mail apps |
| `POST /api/live/join`, `/api/live/questions`, `/api/call/join` | The live rooms |
| `GET /api/library/{slug}/file`, `PUT .../progress` | The book reader |
| `GET /api/recordings/{slug}/video` | The video and audio players, and Duroos audio downloads, for signed-in people |
| `GET /promo/{code}` | A discount link to share |
| `GET /api/print/{book}/{part}` | Signed print files for Lulu |

The full description is in [`postman/specs/web.openapi.json`](../postman/specs/web.openapi.json). Forms use Next.js server actions.

## Running it

- **Logs and traces** are on for both Workers. The admin writes a `jobs` line every minute saying what each job did.
- **Backups:** D1 can be restored to an earlier point. The R2 buckets have no second copy, so keep your own originals of books and videos.
- **Load:** the assumed scale is small for Workers and D1. The first limits to meet are likely to be email sending rates and live video cost, which is billed by participant minutes.
- **No alerts yet.** Failed jobs, failed email and payments needing attention have to be looked for.

## Choices and what they cost

| Choice | Instead of | Why | What it costs |
|---|---|---|---|
| Next.js on Workers through OpenNext | vinext | Matches the sister projects, and was the stable route | A heavier build; worth revisiting when vinext is stable |
| D1 queried directly | An API service or a CMS | One place for the rules, nothing extra to run | One primary database in Western Europe |
| Email queue in a table | Cloudflare Queues | Easy to read in the admin, no extra service | Retry and pacing rules are ours to write |
| One cron for all jobs | Queues or Workflows | Simple to follow | Long jobs share one run |
| Videos in R2 | Cloudflare Stream | No subscription | One quality only, no transcoding |
| RealtimeKit | A hosted meeting service | The room is part of the site | Cost grows with class size |
| Own reader for books | Sending the PDF | Access can be withdrawn | Deters copying, but is not DRM |
| Cloudflare Access for the admin | Our own admin accounts | No passwords to look after | Access is managed in Zero Trust, not in the app |

## What to change as it grows

1. **Jobs:** move recording copies and newsletters to Queues or Workflows.
2. **Placement:** run the Workers near the database (`placement` in `wrangler.jsonc`), since pages make several queries in turn.
3. **Alerts:** tell someone when a job fails or a payment needs attention.
4. **Video:** move to Stream if viewers on slow connections struggle.
5. **Second teacher:** bookings, availability and classes would each need an owner column.
