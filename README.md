# DR MOBILES + S.S. COMPUTERS — E-commerce Platform

*Two Businesses. One Digital Destination.*

Next.js 16 (App Router, TypeScript) · PostgreSQL 16 (plain SQL migrations via `pg`) · background worker · Anthropic Claude for DR Assist.

Current state and next steps: [`PROGRESS.md`](PROGRESS.md).

---

> **Putting the site online?** Follow [DEPLOY-VERCEL.md](DEPLOY-VERCEL.md): a step-by-step guide for Vercel + a GoDaddy domain.

## Local development

Requirements: Node 20+ (22 tested), PostgreSQL 14+ (16 tested).

```bash
npm install
cp .env.example .env.local        # then fill DATABASE_URL, APP_BASE_URL, TRACKING_LINK_SECRET
npm run db:migrate                # applies db/migrations/*.sql in order (idempotent, advisory-locked)
npm run db:seed-catalog-structure # categories (with invoice company / HSN / GST defaults) + homepage layout
# The three Control Center admins (DRM-OWNER-01, DRM-STOCK-02, DRM-ANALYST-03). Passwords come from the
# environment only (never from source); omit them to get random ones printed once. All three must change
# their password at first sign-in. Add --reset-passwords to issue new temporary passwords later.
ADMIN_OWNER_EMAIL=owner@yourdomain ADMIN_STOCK_EMAIL=stock@yourdomain ADMIN_ANALYST_EMAIL=analyst@yourdomain \
  ADMIN_OWNER_PASSWORD='…' ADMIN_STOCK_PASSWORD='…' ADMIN_ANALYST_PASSWORD='…' npm run admins:provision
npm run dev                       # http://localhost:3000  (admin at /admin)
npm run worker                    # in a second terminal: notifications, reservation expiry, price alerts
```

Optional, **development only**: `npx tsx scripts/seed-demo.ts` adds 14 products labelled `[DEMO]` for UI review (refuses to run against non-local databases; remove with `--remove`).

### Tests

```bash
createdb drmobiles_test            # database name MUST end in _test — the suite drops and recreates its schema
TEST_DATABASE_URL=postgres://user:pw@localhost:5432/drmobiles_test npm test
npm run lint                       # TypeScript type check
```

30 integration tests run against real Postgres: oversell under 20 concurrent checkouts, coupon limits under concurrency, idempotent checkout, server-side pricing, state-machine guards, customer order ownership, payment verification and webhook dedupe, reservation expiry, notification triggers (incl. Out-for-Delivery exactly once), retries/dead-lettering/manual retry, "not configured" honesty, loyalty idempotency, back-in-stock and price-drop alerts, campaign scheduling, homepage draft/publish, PC-builder compatibility, DR Assist fallback.

---

## Production deployment checklist

1. **Database**: managed PostgreSQL with automated daily backups + point-in-time recovery. Run `npm run db:migrate` on each deploy *before* starting the new app version (migrations are additive; take a backup first: `pg_dump -Fc "$DATABASE_URL" > pre-deploy.dump`).
2. **Environment**: set variables from `.env.example` in your host's secret store. Never commit `.env*` files. `TRACKING_LINK_SECRET` must be 32+ random chars (`openssl rand -base64 48`); rotating it invalidates existing tracking links.
3. **Build & run**: `npm ci && npm run build && npm start` (behind HTTPS — secure cookies are enabled when `NODE_ENV=production`).
4. **Worker**: run `npm run worker` as a separate long-lived process (systemd, PM2, or a second container). Multiple instances are safe. Without it, no notifications are sent and unpaid online orders keep holding stock.
5. **Uploads**: images are stored in `UPLOAD_DIR` (default `./storage/uploads`) and served by `/uploads/[name]`. Use a persistent volume and include it in backups. (Object storage such as S3/R2 is a recommended upgrade.)
6. **First admin**: `ADMIN_EMAIL=… npm run db:seed-admin` once; add other staff from Admin → Admin Users. Change the generated password on first sign-in (Account → Change password).
7. **Business content**: fill Admin → Website Settings (phone, address, GSTIN, shipping fee, delivery text) and write/approve every page in Admin → Policies & Pages. Until approved, policy pages show a “draft” banner.
8. **Webhooks**: configure Razorpay and WhatsApp webhook URLs (below) on your public domain.
9. **Keep Next.js patched**: `npm audit` must report 0 vulnerabilities before each release.

---

## Integrations — what to set up

| Integration | Status in code | What you need to provide |
|---|---|---|
| **Payments — UPI QR only** | Implemented & tested. No payment gateway (Razorpay removed by the owner's decision); no COD, cards or Net Banking. | Nothing to configure in code. Admin → Payments: switch UPI QR on and choose the active UPI ID (seeded with `kumarraja98432@oksbi` — active — and `kumarraja98432-1@oksbi`; name in the QR “DR MOBILES & S.S COMPUTER”, name customers' apps show “RAJA KUMAR S”). See *Direct UPI payments — setup and rules* below. Every order gets its own QR generated on the server with the order's exact amount and order number. UPI does not notify websites about payments to a personal UPI ID, so an Admin confirms each payment with the UTR from Google Pay / the bank statement; until then the order stays *Awaiting payment*. |
| **Email** (Resend) | Implemented; **not configured** | Resend account, verified sending domain, `RESEND_API_KEY`, `EMAIL_FROM` on that domain. A Gmail inbox (support.drmobiles@gmail.com) can be the reply-to but is not a transactional sender. |
| **SMS** (MSG91, India) | Implemented; **not configured** | MSG91 account; **DLT registration** (entity/PE ID, header/sender ID, and each template approved on the DLT portal); one `MSG91_TEMPLATE_<EVENT>` per event. Template variables available: `name, order_number, status, total, tracking_url, support_email, courier, tracking_number`. Without a template for an event the message is recorded as *not configured*, never “sent”. |
| **WhatsApp** (Meta Cloud API) | Implemented incl. signed status webhook; **not configured** | WhatsApp Business account, phone-number ID, permanent token, app secret, **approved templates** (body params: name, order number, tracking link). Messages go only to customers who opted in (Account → Communication preferences). Webhook `https://<domain>/api/webhooks/whatsapp`. |
| **DR & S.S – AI Smart Assistant** (Claude) | Implemented; **not configured** (falls back to plain catalogue search and says so) | `ANTHROPIC_API_KEY` (server only — never in browser code). Model `claude-opus-5-5` at low effort, overridable with `DR_ASSIST_MODEL`. Name, welcome text, Tamil button, voice, photo search, daily request cap: Admin → AI Assistant → Settings. Voice input/read-aloud use the customer's browser (Chrome/Edge/Safari; not every browser supports it). |
| **WhatsApp enquiry buttons** | Implemented | Set the shop's WhatsApp number in Admin → Store Settings. Until a number is set, the buttons are hidden — no number is ever guessed. |
| **Courier tracking** | Not implemented | Statuses and courier/tracking numbers are entered by staff; the site never claims live courier data. |

### Notification rules
- Emitted only from committed status changes through a transactional outbox (`outbox_events`), keyed per status-history row — re-saving the same status is rejected, so it can't re-send.
- Out-for-Delivery SMS: *“DR MOBILES + S.S. COMPUTERS: Your order [no.] is out for delivery today. Track your order: [link]. For assistance, contact support.drmobiles@gmail.com.”*
- Statuses: `queued → processing → accepted` (provider took it) `→ sent/delivered` (only from provider callbacks) or `failed` (retried with exponential backoff, max 5) `→ dead`. A crash mid-send becomes `unknown` and is **not** auto-resent. `not_configured` and `simulated` (dev log mode) are never shown as sent. Failed/dead/unknown can be retried from Admin.

---

## Customer accounts, checkout and invoices

### Sign-in
Customers sign in or create an account with a **one-time code** sent to their **email or mobile number** (`/login`). Codes expire in 10 minutes, can be resent after 60 seconds (3 times per request), allow 5 wrong attempts, and are rate-limited per address (5/hour) and per network (20/hour). Codes are never stored — only an HMAC keyed with `OTP_SECRET`. A guest's cart and wishlist are merged into the account at sign-in. Older password accounts can still use “Sign in with your password”. Staff can't use the customer sign-in.
- Email codes use Resend (`RESEND_API_KEY`, `EMAIL_FROM`). SMS codes need MSG91 with a DLT-approved template (`MSG91_AUTH_KEY`, `MSG91_TEMPLATE_OTP`).
- Development only: with `EMAIL_PROVIDER=log` / `SMS_PROVIDER=log` the code is printed in the **server** log (`[otp:dev] …`). In production nothing is simulated: if a channel isn't configured, the customer is told to use the other one.

### Checkout
Cart → sign in → delivery details → delivery method → review → payment (UPI QR) → confirmation. Each step validates and keeps what was typed (also across a reload). Stock and prices are re-checked on the server when the order is saved; a payment the store rejects fails the order and releases stock, and the customer can put the items back in the cart with one click.

### Dual-brand GST invoices (DR MOBILES / S.S COMPUTERS)
- **Which company:** each storefront category is assigned to DR MOBILES or S.S COMPUTERS (Admin → Company & GST Settings). Products follow their category; “per product” categories (e.g. imported gadgets) use the company set on the product. Never decided from the product name. An order with products from both gets **two invoices**.
- **When:** when the online payment is confirmed (default) or at dispatch (setting — puts IMEI/serial numbers on the invoice), and when an in-store sale is recorded. Created in the same database transaction as the payment confirmation; the worker issues them.
- **Numbers:** `DRM-2026-0001`, `SSC-2026-0001`, credit notes `DRM-CN-2026-0001` … — per company, per year, locked while issuing: unique, never reused, no gaps.
- **GST:** prices are GST-inclusive. Per line: taxable = amount × 100 / (100 + rate) to the paisa; CGST + SGST when the place of supply (delivery state; seller's state for counter sales) is the company's state, IGST otherwise. Coupon discounts and delivery charges are split across lines exactly.
- **PDF:** A4, generated on the server, stored in the database (immutable, SHA-256 recorded) — backed up with the database.
- **Corrections:** issued invoices can't be edited or deleted (database triggers). Unpaid invoices can be cancelled with a reason; paid ones are corrected with **credit notes** (automatic for in-store refunds/cancellations and refunded online orders; manual per item in Admin → Invoices).
- **Delivery:** WhatsApp (Meta Cloud API: uploads the PDF, sends an approved template with the PDF attached) and email (Gmail API from each company's address, PDF attached). Sent automatically once per invoice; retried with backoff on temporary errors; WhatsApp delivered/read/failed comes from the signed webhook. Without credentials a delivery is marked **Not configured** — never “sent”. WhatsApp goes only to customers who opted in at checkout and whose mobile is verified. Admins can resend; customers can download their own invoices and ask for a resend from My Orders.

**Before invoices are issued, complete in Admin → Company & GST Settings:** each company's registered address, state, PIN, GSTIN (validated: format, check digit, state), and optionally UPI ID (shown as a payment QR only on unpaid invoices, and only after you tick that a test payment reached it), terms and signatory. Until then invoices wait (no number is used) and are issued automatically once the details are complete.

**WhatsApp invoice template** (create in Meta Business Manager, category *Utility*, header type *Document*), then set `WHATSAPP_INVOICE_TEMPLATE`:
```
Hello {{1}},

Thank you for shopping with us!

Your order has been successfully confirmed.

Company: {{2}}

Order ID: {{3}}

Invoice Number: {{4}}

Order Amount: ₹{{5}}

Your official invoice PDF is attached to this message.

Thank you for choosing us!

Regards,
{{6}}
```
Webhook (delivery statuses): `{APP_BASE_URL}/api/webhooks/whatsapp` with `WHATSAPP_VERIFY_TOKEN` and `WHATSAPP_APP_SECRET`.

**Gmail:** create a Google Cloud OAuth client, enable the Gmail API, authorise each company mailbox with the `https://www.googleapis.com/auth/gmail.send` scope, and set `GMAIL_CLIENT_ID`, `GMAIL_CLIENT_SECRET`, `GMAIL_REFRESH_TOKEN_DR_MOBILES`, `GMAIL_REFRESH_TOKEN_SS_COMPUTERS`. The company email in settings must be that mailbox (or a verified “send as” alias). Subject: `Your Official Tax Invoice – {Company} – Invoice {number}`.

### Customer data export
Admin → Customers → **Download customer workbook (.xlsx)** (permission *customers.export*, Super Admin by default): sheets Customers (ID, name, verified email, verified mobile, created, marketing consent), Orders, Order Items, Wishlist. Generated on request, never stored or linked publicly; no passwords, codes, tokens or payment details. Every export is recorded (who, when, row counts) in an append-only table.

### Assumptions (easy to change)
- Prices include GST; default GST rate 18% for all categories; HSN codes are common 4-digit headings (Admin → Company & GST Settings, or per product) — **confirm both with your accountant.**
- S.S COMPUTERS' address, phone, email and GSTIN were not provided — left blank, so its invoices wait until they are filled in. DR MOBILES' GSTIN is also needed.
- Invoice numbering resets each calendar year (`DRM-2026-0001`), as in the brief.
- One delivery method: free standard home delivery (existing store setting).
- WhatsApp invoices need the customer's opt-in (checkbox at review) and a verified mobile.

## Customer engagement (dashboard, alerts, rewards, tickets)
**My Account** (`/account`) has one menu for everything: Dashboard (totals), Profile, Orders, Wishlist, Smart Price Alerts, Loyalty Wallet, Recently Viewed, Back-in-Stock Alerts, Support Tickets, Addresses, Notifications and Notification Preferences.

- **Notifications:** one engine for price drops, back in stock, order updates, reward points and ticket replies. Each customer chooses website / email / WhatsApp per topic. Website notifications appear under the bell. Email and WhatsApp go through the existing queue (retries, and an honest “not configured” status when a provider isn't set up). WhatsApp also needs the customer's consent, a verified mobile and Meta-approved templates (`WHATSAPP_TEMPLATE_NOTICE_<TOPIC>`, `WHATSAPP_TEMPLATE_PRICE_DROP`, `WHATSAPP_TEMPLATE_BACK_IN_STOCK`). Staff get a low-stock email when a variant falls to its reorder level. **All of this needs the worker running (`npm run worker`).**
- **Smart price alerts:** any drop, or a target price; checked every 2 minutes against the price a customer would actually pay; one notice per new lower price; never for unconfirmed (placeholder) prices. The product page shows **Price history** only from the store's own recorded price changes. Admin → **Price & Stock Alerts** shows most-watched products and target prices.
- **Stock indicator:** In Stock / Only N Left (each variant's own reorder level) / Currently Unavailable with **Notify Me**. Back-in-stock notices are triggered by a real stock movement, once per subscriber; customers can unsubscribe. The admin shows waiting lists per product and sent / pending / failed messages.
- **Loyalty wallet** (Admin → **Loyalty Points**; off until switched on): points on delivered orders (default ₹100 = 1 point), redeemed at checkout in blocks (default 100 points = ₹10, max 10% of an order). Levels: Silver / Gold / Platinum by 12-month delivered spend, with multipliers. Also festival/promotional campaigns and an optional welcome bonus. Everything goes through an append-only ledger with idempotency keys: no double awards; points are taken back on returns/refunds and redeemed points returned on cancellation, failed payment or refund. **Thresholds and multipliers are starting values — set your own and update the Loyalty terms page.** Birthday rewards are not offered (no date of birth is collected).
- **Support tickets:** numbers `DR-2026-0001` / `SS-2026-0001` per business and year; 10 complaint categories; statuses Open → Assigned → In Progress → Waiting for Customer → Resolved → Closed; private photo/PDF attachments (checked by content, max 5 × 5 MB, stored outside the public folder); customers reply, add files and reopen within 14 days. Admin: filters, assign to any staff member, internal notes, priority, first-reply and resolution times, **Performance report**.
- **360° view:** Admin → product → *360° view*: upload 8–72 turntable photos (optionally per colour). The 360° button (drag / swipe / arrow keys) appears **only** when a set exists; otherwise customers see the normal gallery (thumbnails, click-to-zoom, full screen, colour-matched photos, angle labels). 3D model files are not supported.
- **Recently viewed:** signed-in customers' history is kept on the account (all devices, max 20 — Settings `engagement.recentlyViewedMax`); guests' history stays in their browser only and joins their account when they sign in. Remove items or clear all. Admin → Price & Stock Alerts → *Recently viewed* shows most-viewed products (signed-in customers only).
- **Addresses:** up to 10 saved; the default is filled in at checkout.

## iPhone showroom
`/iphone` (menu: **iPhone**) — hero, iPhone 18 Pro family, iPhone 17 family, full lineup with starting prices, compare (up to 4) and a technology table. Every number comes from the products in the database, so editing a product in Admin updates this page.
- Models added by `scripts/seed-iphones.ts` (re-runnable): iPhone 17, 17e, Air, 18 Pro and 18 Pro Max, each colour × storage as its own stock line, at **Apple India's official prices checked 26 Nov 2026** (marked *verified* with the date; the product's specifications show the source). Specs are only what Apple India shows; Apple doesn't publish RAM, so it says so. **Stock is 0** — enter real quantities in Admin → Stock Update.
- Not added: iPhone 17 Pro / 17 Pro Max (Apple India no longer sells them — resellers only, so no official price to verify); "iPhone 18" and "iPhone 18 Air" don't exist in Apple's lineup. Add any model in Admin → Products.
- Photos: Admin → product → photos, tag each as Front, Back, Front & back, Side, Lifestyle, Detail…; 360° sets of 8–120 frames. Uploads up to 40 MB per request.
- Product pages show a simple **EMI estimate** (price split over 3–24 months, clearly labelled — no bank or no-cost EMI offer is claimed).

## PIN code auto-fill
When a customer types a 6-digit PIN code (checkout and *My addresses*), the website fills in the **state**, **district** and a suggested **city / town**, and offers the local post-office areas as suggestions (e.g. 609607 → Tirunallar, Karaikal district, Puducherry). The customer can change anything; a value they typed themselves is never overwritten, and an unknown PIN only shows "please fill in yourself" — it never blocks an order. The district is saved on orders and saved addresses and shown on the order, admin and invoice. Lookups run on our own server from an offline file (~19,500 PIN codes, `src/data/pincodes.json`) — no outside service, no API key. Sources, licences and how to refresh: `src/data/PINCODES-NOTICE.md`.

## Customer Excel (sign-ins, addresses, orders)
Admin → Customers → **Export** downloads one workbook, read live from the database each time: **Customers** (CUST-000001 IDs, verified mobile/email), **Sign-ins** (every mobile / email one-time-code sign-in: new account or returning, time), **Delivery Addresses** (saved addresses with district and PIN), **Orders** (status, payment, totals, delivery address with district), **Order Items** (SKU, quantity, price at purchase), **Wishlist**. Nothing has to be typed in — sign-ins, addresses and orders are recorded automatically. From the command line: `npx tsx --env-file=.env.local scripts/export-customers.ts out.xlsx`. It never contains one-time codes, passwords or payment details; `*.xlsx` is git-ignored. Note: phone sign-in needs a real SMS provider (`SMS_PROVIDER`) and `OTP_SECRET` set in production.

### iPhone-only store

The storefront currently sells **Apple iPhones and iPhone-compatible accessories only** (migration `024_iphone_only_storefront.sql`, setting `storefront.iphoneOnly`, on by default).

- **What can be published:** a *Phone* with brand **Apple** and "iPhone" in the name or model; or an *Accessory* / *Audio* item whose name or **Compatible models** list names an iPhone (e.g. "iPhone 17 Pro"). The database refuses to publish anything else, from any admin screen, import or script, with a clear message. Other products can stay as drafts.
- **What happened to existing products:** published products that don't qualify were moved to *archived* (their earlier status is kept in `status_before_hide`, with a note in `storefront_hidden_reason`). Nothing was deleted: orders, order items, invoices, stock history and the products themselves are unchanged. Hidden items can't be found, viewed, added to a cart or ordered; carts holding them show "No longer available".
- **Menus, footer, homepage, brands, categories, sitemap, TechVerse and DR Assist** show only sections that have something for sale, so Computers, PC Components, Gaming, Office and the PC Builder link disappear automatically. Customer-facing pages never receive cost prices or supplier details.
- **Adding an iPhone:** Admin → Products → Add product: name (e.g. "Apple iPhone 17 Pro"), category Smartphones, brand Apple, Model (e.g. "iPhone 17 Pro"), product type Phone, storage, colour, condition, price/MRP, cost (admin-only), opening stock, description and warranty. Then add photos on the product page and set Status → Published. It appears on the product page, search, "All iPhones" and the iPhone showroom straight away. Set Status → Archived (or untick a variant's Active box) to take it off sale.
- **To sell other products again** later: `UPDATE settings SET value = '{"iphoneOnly": false}' WHERE key = 'storefront';` and republish the products you want (their previous status is in `status_before_hide`).

### Customer accounts, consent and the Customer Analytics report

- **Accounts.** `/register` creates an account with name, email, optional mobile and a password (Argon2id). The account is created only after the 6-digit code emailed to that address is verified. Passwordless sign-in with a code (`/login`) still works, and code-only customers can set a password from My Account within 15 minutes of signing in. Forgot / reset password, change password, sign out, and **Sign out on all devices** are available. **Remember me** (off by default) keeps a device signed in for 30 days; without it the cookie ends with the browser and the server ends the session after 12 hours. Session tokens are random, httpOnly cookies stored only as SHA-256 hashes, so any session can be revoked.
- **Consent.** Signed-in customers who haven't chosen see an *Allow analytics / Don't allow* choice. Marketing email and marketing SMS are separate choices (registration form, Notification Preferences, **My Account → Privacy & Data**). Every choice is a row in `consent_records` (type, status, source, time; withdrawal time on the earlier "granted" row).
- **Analytics** run only while a signed-in customer's analytics consent is granted (re-checked by the server on every report). Per session: random session ID, random customer ID (`users.analytics_id`), start, last activity, active seconds (page visible and used within the last minute), page-view count and device category (Mobile / Tablet / Desktop / Other). A session ends after 30 minutes without activity. No URLs, clicks, keystrokes, IP addresses, user agents or locations are stored. Guests and staff are never measured. The worker deletes sessions older than `ANALYTICS_RETENTION_DAYS` (default 395).
- **Admin → Customer Analytics** (`customer_analytics.view`, Super Admin by default, grantable per person): date filter, customers, sessions, total and average active minutes, consent counts, devices, pseudonymous session list, deletion requests, and an access log. **Download Excel report** (also needs `customers.export`) fills `src/server/templates/customer-analytics-template.xlsx` (Overview · Customer Register · Session Log · Consent Log, keeping the template's formulas, tables and drop-downs). Every page view and download is written to the append-only audit log, and downloads to `data_exports`. The file is generated from the database on request and never stored.
- **Data rights.** Customers can download their data (JSON), correct their details, withdraw consent, and request deletion. A Super Admin (`users.manage`) anonymises the account from the Customer Analytics page. This removes the name, contact details, password, addresses, lists, alerts, sessions and analytics. Orders and GST invoices are kept for tax law, and consent records stay under the random ID.

## Order → dynamic QR flow (how it works)
Product → Add to cart (quantities, remove, more products; totals recalculate) → Cart → Checkout (sign-in by one-time code, address with PIN auto-fill, delivery) → **Review: customer ID, products with SKU, qty, price, totals → “Final confirm order”** → server validates the cart, re-reads current prices and stock, recalculates the total, reserves the stock and saves the order with a unique order number (one order per click — the request carries an idempotency key) → **payment page: a new UPI QR for that order** (several QR codes when the total is above the ₹1,00,000 per-payment UPI limit), with Download QR, Print QR and Check payment status → the customer pays in their UPI app and taps “I've completed the payment” → **the store confirms the money in Admin → Payments** (UTR + amount received must match) → order becomes Paid → confirmation page with **Print receipt** and the GST invoice.
- The QR holds a `upi://pay` link built on the server from the saved order: the store's UPI ID, name, the exact amount and “Order <number>”. Nothing in it comes from the browser. Refreshing the page shows the same QR; an expired QR is replaced by a new one for the same order; a new order always gets a new QR and payment reference. Changing the cart after confirming means a new order.
- Paid status comes only from the store's verification (no payment gateway is connected; the owner chose direct UPI). Prices on order lines are saved as snapshots, so later price changes don't alter old orders.
- Admin: Orders (filters, each order's items, prices, customer, payment attempts and its QR codes with download), Payments (to verify; filter Waiting / To verify / Successful / Failed / Cancelled / Expired).
- Tables (requested name → table here): Customers → `users` (+ `customer_addresses`); Products → `products` + `product_variants`; Shopping_Cart / Cart_Items → `carts` / `cart_items`; Orders / Order_Items → `orders` / `order_items` (price snapshots); QR_Codes + Payments + Payment_Transactions → `payments` (one row per QR attempt: amount, UPI ID, payload, expiry, status, customer UTR, verified UTR, verifier) + `order_status_history` + `audit_logs`.
- API: `GET/POST/PATCH /api/cart` (cart), `POST /api/checkout` (final confirmation → order), `POST /api/checkout/quote` (server totals), `GET/POST /api/payments/<order>?t=<signed token>` (QR, status, “I've paid”, cancel), `GET /api/delivery?pincode=` (delivery + PIN lookup). Admin actions are server actions with permission checks.
- Tests: `tests/order-qr-flow.test.ts` (one / several products, price change before confirmation, sold out, double confirmation, refresh, new order) and `tests/payments.test.ts` (QR per order, split payments, reported ≠ paid, admin confirm/reject, amount mismatch, reused UTRs). Run `npm test`.

## Direct UPI payments — setup and rules
**Change the merchant name or UPI ID:** Admin → **Payments** → *UPI settings* (needs the *settings.manage* permission). For each UPI ID set the **UPI ID**, the **Name in the QR** (merchant name, e.g. DR MOBILES & S.S COMPUTER) and the **Name customers' apps show** (the registered account name, e.g. RAJA KUMAR S — apps display this, so customers know it's right). Pick which one is **Active**; new QR codes use it. Add a UPI ID in the empty last row; remove one by clearing its UPI ID and names. Nothing is hard-coded and no code change or redeploy is needed. Before going live, make a ₹1 test payment to each UPI ID from a different phone.

**How a payment works:** the server calculates the order total and creates a unique order number → a QR is generated on the server (`upi://pay?pa=<UPI ID>&pn=<name>&am=<exact amount>&cu=INR&tn=Order <number>`), valid 15–60 minutes (setting) → the page shows the QR, amount, UPI ID with **Copy UPI ID**, order number, and on phones **Open a UPI app** → the customer reviews and approves inside their UPI app → they tap **I've completed the payment** and may enter the UPI reference (UTR) → the order stays **Awaiting payment** → an Admin finds the money in Google Pay / the bank app and confirms it in Admin → Payments.
- The browser can't change the amount or UPI ID: the amount comes from the order on the server (and is re-checked against the order lines), and a customer can only switch to one of *your* listed UPI IDs by its id (“Payment not going through? Pay to our other UPI ID” — useful if a UPI app reports a limit).
- Never paid automatically: not on “I've paid”, not on returning from a UPI app, not from a screenshot. The website never asks for a UPI PIN, bank password or OTP.
- **Expired:** the QR stops being shown; if the customer already paid they tap “tell us you've paid” instead of paying again. Unpaid orders release their stock when the hold ends. **Cancelled:** the customer can get a new QR; the order stays open until the hold ends.
- **Confirming:** enter the UTR from *your* statement and the **amount actually received**. If the amount doesn't match, the confirmation is refused — contact the customer, refund or collect the difference, then **Reject → Amount mismatch**. Each UTR can confirm only one order; a reference the customer gives that was already used is refused, and a reference given on two orders is flagged as a possible duplicate. If the customer was shown QR codes for more than one of your UPI IDs, the admin screen says so — check each.
- **Orders above ₹1,00,000:** UPI allows up to ₹1,00,000 per payment to a personal UPI ID, so the order is split into several QR codes (₹1,00,000 each + the remainder, adding up exactly to the total; notes “Order … part 1/2”). The customer enters one UTR per payment; to confirm, enter all the UTRs (comma-separated) and the total received. Some banks also cap the daily total, so a customer may pay the rest the next day (stock stays held for the hold time).
- **Reject reasons:** Not received / Amount mismatch / Duplicate / Cancelled by customer / Other — the order is released and the customer can reorder.
- Limits of personal UPI IDs: UPI does not tell a website about payments to a personal UPI ID, so manual confirmation is required; banks may also cap the number or value of payments a personal account can receive per day. A merchant (business) UPI ID from your bank avoids those caps and can be entered the same way.

## TechVerse 360° — guided shopping journey
`/techverse` (also **ENTER TECHVERSE** on the home page hero and *TechVerse 360°* in the main menu) is a step-by-step shopping journey on one page: Welcome → choose a mission (smartphone, laptop, desktop/gaming PC, mobile accessories, computer accessories, gaming; *Build your PC* opens the existing PC builder) → one question per screen (Back / Skip / Continue, progress bar) → three personal matches (**Best Match / Best Performance / Best Value**) with the reasons → explore & choose colour/variant (photos and the 360° view when uploaded) → compatible accessories → cart (quantity, remove, save for later, real totals) → the normal checkout (UPI QR verified by the store).
- Recommendations use only what is recorded on each product (price, stock, brand, RAM / storage / processor / graphics in its specs). A preference only counts when the product has that information; nothing is guessed. Answer choices for brand and type come from the live catalogue. Add specs to products to make matches sharper.
- Phone cases / tempered glass / screen guards are suggested only when their *Compatible models* name that phone; chargers, cables and audio are shown as general items.
- **Compare** (`/compare`) now ends with a plain "Which is better for you?" summary built from the compared products' recorded specs and prices.
- **Unboxing:** after a payment is verified (order status *paid*), the confirmation page shows a short "Your new tech journey begins!" animation once — skippable, and never shown for unverified payments or to visitors who prefer reduced motion.
- Animations are CSS + the browser's Web Animations API (no extra libraries); reduced-motion settings are respected. The hero devices are labelled illustrations; real photos appear on products.

## Accessories catalogue
Accessories menu cards, in order: Chargers, Data Cables, Power Banks, Mobile Accessories, Back Cases, Mobile Displays, Headphones, Screen Guards, Tempered Glass, Other Accessories (other existing accessory categories follow). Existing categories were kept — `chargers-cables` and `audio` were only renamed to *Chargers* and *Headphones*.

- **Adding an accessory:** Admin → Add Product, choose the category, then fill *Accessory details*: phone brand it fits, compatible models (one per line — these drive “search by phone model” and the AI's compatibility answers), type, material, colour (per variant), connectivity, battery life (as stated by the brand), display quality/type, touch. Upload real photos of the exact item; the site does not supply product photos.
- **Displays:** quality must be one of Original / Service pack / OEM / Compatible before a display can be published. The database refuses an OEM or Compatible display whose name or short description says “original”. Purchase price stays in the admin only.
- **Brands & Mobile Models** (Admin → Inventory tools): the phone models offered in the compatible-models picker.
- **Filters:** phone model, brand it fits, display quality and type, touch, product type, connectivity, colour, price, in stock; sort by price, latest, best selling.
- No accessory products, prices or specifications were invented: the new categories show “Coming soon” until you add products.

## AI assistant — admin
Admin → **AI Assistant** (needs support, reports/analysis or AI-configuration permission; each tab is checked on the server):
- **Analytics** — conversations, questions, possibly-unanswered replies, 👍/👎, escalations, photo searches, top searches/categories, and chat-assisted purchases (paid order by the same signed-in customer within 24 h containing a product the assistant showed). All from recorded data.
- **Conversations** — search and filter (escalated, unanswered, negative feedback, status, business, date); open one to assign it to staff and mark it resolved.
- **Knowledge & FAQs** — short answers the assistant can use. Policies, warranty and delivery settings are read directly from the store.
- **Settings** — on/off, name, tagline, welcome message, support hours, Tamil, voice, photo search, daily cap. Coupons appear in the assistant only when ticked “Show in AI assistant” on the coupon.
- **Business AI** — private assistant for staff: sales, best sellers, categories, brands, low stock, order backlog, assistant stats. Profit figures are given only to staff with finance access. It reads fixed reports only (no free database access), and every question is written to the activity log.

The customer assistant can only use fixed, read-only tools: products/stock/offers from the catalogue, the signed-in customer's own orders, invoices and warranty, delivery estimates, and adding to the customer's own cart. It never sees purchase prices, profit or admin data, never completes a purchase (checkout stays with the customer), and if data can't be fetched it says: “I'm temporarily unable to retrieve the latest information…”.

## Initial inventory
`npm run db:seed-inventory` loads the owner's 50 products (idempotent). They start as drafts with 0 stock and "Price Verification Required". Enter purchase and selling prices in **Price Reference**, add stock in **Stock Management**, then publish.

## Database (Supabase or any PostgreSQL 16)
The app talks to PostgreSQL directly, so a Supabase project works by setting `DATABASE_URL` to its connection string and running `npm run db:migrate`. All data access is server-side with role checks in the app; no database keys reach the browser. Supabase Row Level Security and Supabase Realtime are not needed: access control is enforced on the server for every request, audit tables are protected by database triggers, and live stock updates use Postgres LISTEN/NOTIFY. Keep the Supabase service-role key out of the app entirely — only `DATABASE_URL` is used, server-side.

## Where to configure the store
| Setting | Where |
|---|---|
| Store name, contact details | Admin → Users & Settings |
| Store locations (Karaikal, Trichy, default store) | Admin → Store Locations |
| Staff accounts & roles (Admin, Inventory Manager, Sales Staff, Read-only) | Admin → Admin Users; permissions in `src/server/rbac.ts` |
| GST rate | Per product, on the product form |
| Currency (INR), time zone (Asia/Kolkata), product spec templates | `src/config/store.ts` |
| Secrets (payments, email, SMS, WhatsApp, AI) | Server environment variables only — see `.env.example` |

## Architecture at a glance

```
src/app/(store)/…      storefront pages          src/app/admin/…   admin control center (RBAC on every page/action)
src/app/api/…          JSON routes (same-origin checked, rate-limited), payment & WhatsApp webhooks
src/server/            business logic: orders (state machine), inventory (atomic stock), coupons, pricing,
                       payments/razorpay, notify/{engine,providers,messages}, content, metrics, assist, pcbuilder, loyalty
db/migrations/         001_core, 002_commerce, 003_engagement
scripts/               migrate, create-admin, seed-structure, seed-demo (dev), worker
tests/                 vitest integration tests (real Postgres)
```

Key guarantees: all money in integer paise; prices, discounts, shipping and stock recomputed server-side at checkout inside one transaction with row locks; DB `CHECK` constraints make negative stock impossible; checkout is idempotent per client key; payments are marked paid only after HMAC-verified checkout signature or webhook, with amount check; late payments on cancelled orders are flagged for refund, never silently “un-cancelled”.

### Admin Control Center (sign in at `/admin-login`)
| Login ID | Role | Can | Cannot |
|---|---|---|---|
| DRM-OWNER-01 | Super Admin | everything: admins, permissions, security settings, prices, sales, purchases, finance, logs | — (no one can remove a Super Admin's rights) |
| DRM-STOCK-02 | Stock Admin | products, categories, stock in/out/transfer/correction/bulk, damaged & returns, purchases, inventory reports | admin management, security settings, finance, deleting logs; prices only if the Super Admin grants *Price Management* |
| DRM-ANALYST-03 | Analyst | dashboard, sales, business analysis, financial reports, report downloads (read-only) | any change to stock, prices, products or admins |

Per-person grants/revokes are set in **Admin Management**; *admin management* and *security settings* can never be granted. Every page and every server action checks the permission on the server (the sidebar only hides links).

Sign-in security: Argon2id password hashes; forced change of temporary passwords (12+ chars, upper/lower/number/symbol); optional or required authenticator-app 2FA (TOTP, secret AES-256-GCM encrypted with `TOTP_ENC_KEY`, codes can't be replayed, 8 one-time recovery codes); lockout after repeated failures; each admin has independent sessions (all three can be signed in at once, on several devices); login history, sign-in email alerts and "sign out other devices". `audit_logs` and `login_events` are append-only — a database trigger rejects UPDATE/DELETE.

Realtime: every stock movement fires `pg_notify('stock_changed')`; `/api/admin/events` (Server-Sent Events) pushes it to open admin pages, which refresh within a second. Stock changes all go through one function that locks the row and refuses negative stock, recording quantity before/after in the ledger.

Figures: profit is computed only from recorded transactions — in-store sales (less refunds) and online orders with verified payment — using the cost captured at the time of sale. Net profit appears only once expenses are entered. Purchases never count as sales.

### Other staff roles
Super Admin (all), Product Manager (catalogue, inventory, IMEI/serial), Order Manager (orders, fulfilment, returns, repairs, notification retry), Marketing Manager (homepage, campaigns, coupons, reports), Support Agent (tickets, read-only orders with masked contact details). Enforced server-side; sensitive actions are written to `audit_logs`.

### Security notes
Argon2id password hashing (older scrypt hashes are upgraded at next sign-in); httpOnly SameSite=Lax session cookies (hashed tokens in DB); Origin checks on JSON POSTs (Server Actions have Next's built-in check); Postgres-backed rate limits on login, signup, checkout, tracking lookup, tickets, chat; uploads accepted only as real JPEG/PNG/WebP by magic bytes, ≤5 MB, random names, served with `nosniff` + sandbox CSP (no SVG); tracking links are HMAC tokens showing status and items only (no address/phone/payment data); DR Assist has no SQL/admin access — fixed read-mostly tools, order lookups bound to the signed-in user id from the session.

## Branding
`public/brand/dr-mobiles-logo.jpeg` is the supplied DR MOBILES artwork, byte-identical to the original. `public/brand/ss-computers-logo.jpg` is the supplied S.S. COMPUTERS badge, also byte-identical, shown on a dark tile.
