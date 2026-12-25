# ROL-EMS Resort & Sports Complex

Court and training-floor booking with pickleball modules (booking, open play, tournaments, roulette, coaching, shop), powered by Next.js 16 + Tailwind CSS v4.

## Setup

1. Clone the repo and install dependencies:

   ```bash
   git clone https://github.com/strajec-dev/Rol-ems.git
   cd rol-ems
   pnpm install
   ```

2. Create a file named `.env.local` in the project root and paste the following inside:

   ```env
   PAYMONGO_SECRET_KEY=sk_test_your_paymongo_secret_key
   PAYMONGO_WEBHOOK_SECRET=whsk_your_paymongo_webhook_secret

   # Email (receipts) - SMTP
   SMTP_HOST=smtp.gmail.com
   SMTP_PORT=587
   SMTP_USER=your_email@gmail.com
   SMTP_PASS=your_gmail_app_password
   SMTP_FROM=ROL-EMS Resort <your_email@gmail.com>

   NEXT_PUBLIC_SITE_URL=https://rol-ems.vercel.app

   # Database (Prisma) - Supabase
   DATABASE_URL="postgresql://postgres.your_supabase_ref:your_password@aws-0-ap-northeast-1.pooler.supabase.com:5432/postgres?sslmode=no-verify"
   SESSION_SECRET="any_random_secret_string_here"
   ```

3. Run the dev server:

   ```bash
   pnpm dev
   ```

## ⚠️ Secrets

These files contain live credentials and must never be committed. Keep this repo private.

| Variable                  | What it is                                 |
| ------------------------- | ------------------------------------------ |
| `PAYMONGO_SECRET_KEY`     | PayMongo API key (test mode: `sk_test_…`)  |
| `PAYMONGO_WEBHOOK_SECRET` | PayMongo webhook signing secret            |
| `SMTP_PASS`               | Gmail app password for sending receipts    |
| `DATABASE_URL`            | Supabase PostgreSQL connection string      |
| `SESSION_SECRET`          | Any random string used for session signing |

> The real values live only in `.env.local` (gitignored). Never paste live secrets into any committed file — GitHub will block the push.

## Payments

Online guest payments use PayMongo's **Hosted Checkout v2** (`POST /v2/checkout_sessions`). Guests are redirected to PayMongo's hosted page and choose the payment type there — Card (credit/debit/prepaid, including ATM cards), GCash, Maya, or QR Ph. Card details are never collected on our site.

| Where           | Method                                                        | How it works                                                                                                                                                                                                                     |
| --------------- | ------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Guest checkout  | Card, GCash, Maya, QR Ph (`card`, `gcash`, `paymaya`, `qrph`) | Server creates a Checkout Session with the enabled methods and redirects to `checkout_url`. The success URL only carries `?ref=<booking reference>`, so the success page polls `/api/receipt?ref=...` until the payment settles. |
| Admin / counter | QR Ph (`qrph`)                                                | The admin generates a 15-minute QR Ph code. The guest scans it with GCash, Maya, or a bank app. This still uses a Payment Intent.                                                                                                |

The webhook endpoint **must be subscribed to**:

- `checkout_session.payment.paid` — primary confirmation for guest Hosted Checkout
- `payment.paid` — admin/counter QR Ph links and older Payment Intents

The booking is flipped to `paid` by `lib/payment-fulfillment.ts`. Whichever lands first — the webhook or the success page calling `/api/receipt` — sends the receipt email; the other request sees the booking is already paid and skips it, so guests never get duplicate receipts. PayMongo's own receipt email is disabled (`send_email_receipt: false`) because `lib/email.ts` sends our branded receipt instead.

Optional: set `PAYMONGO_PAYMENT_METHODS=card,gcash,paymaya,qrph` to change which methods appear on the hosted page. Invalid values are ignored; the default is all four. The guest checkout route caps payments at ₱100,000 per transaction. Fees depend on the chosen method; QR Ph counter links are currently 1.34% + 12% VAT.

To test locally, set `PAYMONGO_SECRET_KEY` to an `sk_test_…` key. If the key is missing or still the placeholder, checkout falls back to a simulated success page so the UI stays clickable.

## Uptime & Keep-Awake

This repository also runs [Upptime](https://upptime.js.org) to monitor the live site and keep Vercel + Supabase warm.

- Checks: the website (`/`) and `/api/health` (which runs a real database query).
- Schedule: every 15 minutes, plus a daily summary.
- Status page: <https://jdomelaurente.github.io/rol-ems/>
- Downtime opens a GitHub issue automatically and closes it when the service recovers.

Setup requirements (one-time, in GitHub settings):

1. Add a fine-grained or classic personal access token with `repo` + `workflow` scopes as the `GH_PAT` secret.
2. Under **Settings → Pages**, set the source to the `gh-pages` branch.
3. Run the **Setup CI** workflow once, then the **Uptime CI** workflow.

<!--start: status pages-->
<!-- This summary is generated by Upptime (https://github.com/upptime/upptime) -->
<!-- Do not edit this manually, your changes will be overwritten -->
<!-- prettier-ignore -->
| URL | Status | History | Response Time | Uptime |
| --- | ------ | ------- | ------------- | ------ |
| <img alt="" src="https://icons.duckduckgo.com/ip3/rol-ems.vercel.app.ico" height="13"> [ROL-EMS Website](https://rol-ems.vercel.app) | 🟩 Up | [rol-ems-website.yml](https://github.com/Jdomelaurente/rol-ems/commits/HEAD/history/rol-ems-website.yml) | <details><summary><img alt="Response time graph" src="./graphs/rol-ems-website/response-time-week.png" height="20"> 409ms</summary><br><a href="https://Jdomelaurente.github.io/rol-ems/history/rol-ems-website"><img alt="Response time 636" src="https://img.shields.io/endpoint?url=https%3A%2F%2Fraw.githubusercontent.com%2FJdomelaurente%2Frol-ems%2FHEAD%2Fapi%2Frol-ems-website%2Fresponse-time.json"></a><br><a href="https://Jdomelaurente.github.io/rol-ems/history/rol-ems-website"><img alt="24-hour response time 151" src="https://img.shields.io/endpoint?url=https%3A%2F%2Fraw.githubusercontent.com%2FJdomelaurente%2Frol-ems%2FHEAD%2Fapi%2Frol-ems-website%2Fresponse-time-day.json"></a><br><a href="https://Jdomelaurente.github.io/rol-ems/history/rol-ems-website"><img alt="7-day response time 409" src="https://img.shields.io/endpoint?url=https%3A%2F%2Fraw.githubusercontent.com%2FJdomelaurente%2Frol-ems%2FHEAD%2Fapi%2Frol-ems-website%2Fresponse-time-week.json"></a><br><a href="https://Jdomelaurente.github.io/rol-ems/history/rol-ems-website"><img alt="30-day response time 622" src="https://img.shields.io/endpoint?url=https%3A%2F%2Fraw.githubusercontent.com%2FJdomelaurente%2Frol-ems%2FHEAD%2Fapi%2Frol-ems-website%2Fresponse-time-month.json"></a><br><a href="https://Jdomelaurente.github.io/rol-ems/history/rol-ems-website"><img alt="1-year response time 636" src="https://img.shields.io/endpoint?url=https%3A%2F%2Fraw.githubusercontent.com%2FJdomelaurente%2Frol-ems%2FHEAD%2Fapi%2Frol-ems-website%2Fresponse-time-year.json"></a></details> | <details><summary><a href="https://Jdomelaurente.github.io/rol-ems/history/rol-ems-website">100.00%</a></summary><a href="https://Jdomelaurente.github.io/rol-ems/history/rol-ems-website"><img alt="All-time uptime 100.00%" src="https://img.shields.io/endpoint?url=https%3A%2F%2Fraw.githubusercontent.com%2FJdomelaurente%2Frol-ems%2FHEAD%2Fapi%2Frol-ems-website%2Fuptime.json"></a><br><a href="https://Jdomelaurente.github.io/rol-ems/history/rol-ems-website"><img alt="24-hour uptime 100.00%" src="https://img.shields.io/endpoint?url=https%3A%2F%2Fraw.githubusercontent.com%2FJdomelaurente%2Frol-ems%2FHEAD%2Fapi%2Frol-ems-website%2Fuptime-day.json"></a><br><a href="https://Jdomelaurente.github.io/rol-ems/history/rol-ems-website"><img alt="7-day uptime 100.00%" src="https://img.shields.io/endpoint?url=https%3A%2F%2Fraw.githubusercontent.com%2FJdomelaurente%2Frol-ems%2FHEAD%2Fapi%2Frol-ems-website%2Fuptime-week.json"></a><br><a href="https://Jdomelaurente.github.io/rol-ems/history/rol-ems-website"><img alt="30-day uptime 100.00%" src="https://img.shields.io/endpoint?url=https%3A%2F%2Fraw.githubusercontent.com%2FJdomelaurente%2Frol-ems%2FHEAD%2Fapi%2Frol-ems-website%2Fuptime-month.json"></a><br><a href="https://Jdomelaurente.github.io/rol-ems/history/rol-ems-website"><img alt="1-year uptime 100.00%" src="https://img.shields.io/endpoint?url=https%3A%2F%2Fraw.githubusercontent.com%2FJdomelaurente%2Frol-ems%2FHEAD%2Fapi%2Frol-ems-website%2Fuptime-year.json"></a></details>
| <img alt="" src="https://icons.duckduckgo.com/ip3/rol-ems.vercel.app.ico" height="13"> [ROL-EMS API & Database](https://rol-ems.vercel.app/api/health) | 🟩 Up | [rol-ems-api-and-database.yml](https://github.com/Jdomelaurente/rol-ems/commits/HEAD/history/rol-ems-api-and-database.yml) | <details><summary><img alt="Response time graph" src="./graphs/rol-ems-api-and-database/response-time-week.png" height="20"> 1801ms</summary><br><a href="https://Jdomelaurente.github.io/rol-ems/history/rol-ems-api-and-database"><img alt="Response time 1462" src="https://img.shields.io/endpoint?url=https%3A%2F%2Fraw.githubusercontent.com%2FJdomelaurente%2Frol-ems%2FHEAD%2Fapi%2Frol-ems-api-and-database%2Fresponse-time.json"></a><br><a href="https://Jdomelaurente.github.io/rol-ems/history/rol-ems-api-and-database"><img alt="24-hour response time 1784" src="https://img.shields.io/endpoint?url=https%3A%2F%2Fraw.githubusercontent.com%2FJdomelaurente%2Frol-ems%2FHEAD%2Fapi%2Frol-ems-api-and-database%2Fresponse-time-day.json"></a><br><a href="https://Jdomelaurente.github.io/rol-ems/history/rol-ems-api-and-database"><img alt="7-day response time 1801" src="https://img.shields.io/endpoint?url=https%3A%2F%2Fraw.githubusercontent.com%2FJdomelaurente%2Frol-ems%2FHEAD%2Fapi%2Frol-ems-api-and-database%2Fresponse-time-week.json"></a><br><a href="https://Jdomelaurente.github.io/rol-ems/history/rol-ems-api-and-database"><img alt="30-day response time 1452" src="https://img.shields.io/endpoint?url=https%3A%2F%2Fraw.githubusercontent.com%2FJdomelaurente%2Frol-ems%2FHEAD%2Fapi%2Frol-ems-api-and-database%2Fresponse-time-month.json"></a><br><a href="https://Jdomelaurente.github.io/rol-ems/history/rol-ems-api-and-database"><img alt="1-year response time 1462" src="https://img.shields.io/endpoint?url=https%3A%2F%2Fraw.githubusercontent.com%2FJdomelaurente%2Frol-ems%2FHEAD%2Fapi%2Frol-ems-api-and-database%2Fresponse-time-year.json"></a></details> | <details><summary><a href="https://Jdomelaurente.github.io/rol-ems/history/rol-ems-api-and-database">100.00%</a></summary><a href="https://Jdomelaurente.github.io/rol-ems/history/rol-ems-api-and-database"><img alt="All-time uptime 40.93%" src="https://img.shields.io/endpoint?url=https%3A%2F%2Fraw.githubusercontent.com%2FJdomelaurente%2Frol-ems%2FHEAD%2Fapi%2Frol-ems-api-and-database%2Fuptime.json"></a><br><a href="https://Jdomelaurente.github.io/rol-ems/history/rol-ems-api-and-database"><img alt="24-hour uptime 100.00%" src="https://img.shields.io/endpoint?url=https%3A%2F%2Fraw.githubusercontent.com%2FJdomelaurente%2Frol-ems%2FHEAD%2Fapi%2Frol-ems-api-and-database%2Fuptime-day.json"></a><br><a href="https://Jdomelaurente.github.io/rol-ems/history/rol-ems-api-and-database"><img alt="7-day uptime 100.00%" src="https://img.shields.io/endpoint?url=https%3A%2F%2Fraw.githubusercontent.com%2FJdomelaurente%2Frol-ems%2FHEAD%2Fapi%2Frol-ems-api-and-database%2Fuptime-week.json"></a><br><a href="https://Jdomelaurente.github.io/rol-ems/history/rol-ems-api-and-database"><img alt="30-day uptime 61.78%" src="https://img.shields.io/endpoint?url=https%3A%2F%2Fraw.githubusercontent.com%2FJdomelaurente%2Frol-ems%2FHEAD%2Fapi%2Frol-ems-api-and-database%2Fuptime-month.json"></a><br><a href="https://Jdomelaurente.github.io/rol-ems/history/rol-ems-api-and-database"><img alt="1-year uptime 40.93%" src="https://img.shields.io/endpoint?url=https%3A%2F%2Fraw.githubusercontent.com%2FJdomelaurente%2Frol-ems%2FHEAD%2Fapi%2Frol-ems-api-and-database%2Fuptime-year.json"></a></details>

<!--end: status pages-->
