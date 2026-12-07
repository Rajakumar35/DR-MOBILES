# Progress record

Resume from here — do not redo the audit. Last updated: 2026-11-25.

## Starting point
No existing code was available to the build session (empty workspace; the only accessible GitHub repo was unrelated). Built new, per the owner's instruction, using screenshots of an earlier site design for layout cues only. Unverified claims shown in those screenshots ("1,200+ products", "4.6★", "1 Year warranty", "2–4 day delivery") were deliberately **not** reproduced.

## Design reference
The owner's screenshots (earlier site design) are the visual reference: navy utility bar, two-brand header with taglines, navy hero with stats, trust strip, category cards, 5-up product cards (brand, variant line, rating, % OFF, warranty lines, outlined Add to Cart, wishlist heart), PDP with swatches/storage options, spec checklist, Buy Now + Add to Cart, info strip and tabs, collapsible listing filters with price presets, navy admin sidebar with top bar, KPI icon cards, order status tabs, and a two-column Add Product form with spec rows. Their unverified figures/claims were not copied: hero stats, ratings, warranty lines and delivery text render only from real data/settings.
Migrations added for this: `004_service_warranty.sql` (separate service-warranty text), `005_more_sections.sql` (why_choose, help_cta homepage sections). Existing installs: `npm run db:migrate`, then optionally `npx tsx scripts/seed-structure.ts --reset-homepage` to adopt the new default homepage layout (soft-deletes current sections).

## Order tracking (2026-11-24)
Six customer stages (Placed, Confirmed, Processing incl. Packed, Shipped, Out for Delivery, Delivered) on /track/<id> (signed link, no address) and /account/orders/<id> (signed-in, with address). Guest lookup at /track needs order ID + checkout email OR mobile. Admin: status dropdown, courier partner, tracking number, https courier tracking link, estimated delivery date (audited); filters by date, payment, category, store; sort. shipped_at/delivered_at stamped on transition. Delay notice when the estimated date passes. Items labelled by store (products.store, snapshotted on order_items). Staff alert email (Settings, default support email) for new orders, cancellation/return requests, delivery exceptions. Migration 006_tracking.sql. No courier API is integrated: stages and dates come only from what staff record.

## Inventory management system + store promises (2026-11-24, owner's master prompt)
Owner's answers:
- Keep both the customer store and the admin.
- UPI QR only.
- 3-year service warranty on all products.
- Free delivery to all of India.

Migrations `012_inventory_pro.sql` and `013_password_resets.sql`; seed with `npm run db:seed-inventory`.

**Initial inventory**
- Exactly 50 parent products from the owner's list, each with variants (colour / RAM / storage) and readable SKUs (e.g. `AI16-128GB-BLA`).
- Only the given data is used. Suggested prices are stored as *planning figures*.
- Selling price is unconfirmed, stock is 0, and status is "Price Verification Required". All are drafts.
- "Series" items are marked provisional.
- Publishing is blocked until a real selling price is entered and the exact model is set.

**Inventory model**
- Seven inventory categories (editable; delete only when unused). Each store category maps to one.
- Variant fields: RAM, storage, colour, processor, graphics and model number.
- Flipkart reference price, MRP, URL, verification status and date. Prices are entered by hand and never fetched. "Verified" requires a price and a flipkart.com URL.
- Purchase and selling prices; Profit = Selling − Purchase; Margin = Profit ÷ Selling.
- Price history for every price field.
- Stock transactions record before/after quantities.
- Stock status: In Stock above the threshold (default 5), Low 1–5, Out 0.

**Admin screens**
- Sidebar in the requested order, collapsible, with a phone menu.
- Dashboard: totals, donut, stock bars, monthly purchases line, profit by category, recently added, recent changes.
- Stock Management table with image, RAM/storage/colour, the three prices, per-store stock and status. Filters: category, brand, colour, RAM, storage, price range and status. Sorts as requested; Excel and CSV export.
- Price Reference & Profit page with inline update and history.
- Add Product: all fields, multiple variant rows, image preview, automatic SKU.
- Variant duplicate. Product and variant delete only when no history exists (otherwise archive).
- Reports library: 11 reports as Excel (.xlsx), CSV and printable PDF.
- Settings: warranty, delivery, low-stock threshold, database status and backup downloads.
- Password reset: hashed one-time 30-minute links that sign out every session.

**Store**
- Homepage banner "SHOP SMART. SHOP WITH CONFIDENCE.", warranty section, "FREE DELIVERY | GET YOUR PRODUCT WITHIN 2–4 DAYS" banner, real reviews only, and about/contact sections.
- Product page: brand + service warranty, free delivery with dates in business days, PIN checker, Buy Now.
- Checkout: PIN serviceability (also enforced on the server), "Delivery FREE ₹0", estimated dates and warranty summary.
- Pages: Warranty, Shipping, Contact (map; WhatsApp shown only once a number is set) and About commitments.

**Fixed:** checking delivery inside order placement could deadlock the database pool; it now reuses the transaction's connection.

**Verified:** 67/67 tests (8 new), production build, and a Playwright run on desktop and mobile with no console errors.

## Compare & Custom PC Builder redesign (2026-11-24)
- **Compare** (`/compare`):
  - By budget: choose a category and a price range; up to 4 best matches are shown, in-stock first.
  - Product by product: start from any product, add or remove items on the page (max 4).
  - Specs grouped as Overview, Specifications and Ownership; rows that differ are highlighted, with a "Only differences" toggle.
  - Labels for lowest price and MRP savings; sticky first column on mobile.
- **PC Builder** (`/pc-builder`):
  - The customer picks a purpose (office, home, gaming, editing) and a budget, then gets a suggested in-stock compatible build.
  - Any component can be changed from option lists with key specs, price and stock.
  - Summary has a budget meter, live compatibility checks and the delivery promise.
  - Rules are shared in `src/lib/pccompat.ts` and re-checked on the server before adding to cart, which now also requires every required part.
- **PC build delivery:** "Delivered in 4 days after the order is placed" — owner-specified, in `PC_BUILD_DELIVERY_DAYS` (`src/config/store.ts`).
- **Demo seed:** 12 more `[DEMO]` PC parts in dev, so choices and incompatibilities are visible. The seed now writes per-location stock.
- **Tests:** 58/58 (4 new builder tests). Build passes. Playwright desktop + mobile with no overflow and no console errors.

## Payments: UPI QR only, no gateway (2026-11-24, later)
Owner's decision: Razorpay removed. Migration `011_upi_only.sql`:
- UPI QR is on, with `kumarraja98432@oksbi` (UPI ID 1) active.
- Razorpay code, routes and webhook are deleted.
- Net Banking is gone with it; it needs a gateway.

Every order gets its own server-generated QR with its exact amount; checked by decoding screenshots of a ₹1,499 and a ₹3,990 order. Payments are confirmed by an Admin using the UTR. 54/54 tests and the build pass.

## Payments: Net Banking + UPI QR only (2026-11-24) — superseded above
Migration `009_payment_methods.sql`.
- **Methods:** checkout offers only **Net Banking** and **UPI QR — Scan and Pay**. COD was removed from checkout, settings and the order schema for new orders; old COD orders keep their history.
- **Checkout flow:** checkout saves the order with stock held and opens `/pay/<order>` through a signed link. That page shows:
  - the order summary and the amount payable;
  - both methods, with one Pay Now button;
  - the QR, a countdown and scan instructions;
  - live status: pending, being verified, confirmed, failed, cancelled or expired, with retry.
- **Amount and attempts:** the amount is re-checked from the order lines, discount, delivery and tax on the server. Every attempt has its own unique reference. Callbacks and webhooks are idempotent.
- **Razorpay modes:**
  - Net Banking runs on Razorpay's hosted checkout, restricted to Net Banking.
  - With dynamic QR, Razorpay creates a single-use QR for the exact amount.
  - In both, an order is marked paid only when Razorpay's API or a signed webhook confirms it.
- **Direct UPI mode:**
  - The QR is generated per order by our server, for the selected UPI ID and the exact amount. The owner's static QR images are never shown.
  - "I've paid" plus a customer UTR is only a hint. The order stays "Awaiting payment" and is not auto-cancelled.
  - An Admin (permission `payments.verify`) confirms it with the UTR from the bank statement. A UTR can confirm only one payment, and every confirmation or rejection is audited.
- **Admin:** Admin → Payments has mode and destination settings, the verification queue, a setup checklist and recent attempts. On the order page, payment status is shown separately from fulfilment status. The dashboard has a "UPI to verify" count.
- **Verified:**
  - 56/56 tests (12 new payment tests).
  - Production build.
  - Playwright run on desktop and mobile:
    - configure direct UPI;
    - check out;
    - QR decoded from the screenshot = correct UPI ID, payee, amount and order;
    - report payment;
    - admin confirm;
    - customer sees confirmation;
    - QR expiry and regeneration.
  - Net Banking and Razorpay QR are tested only against a mocked Razorpay API. **Not yet verified with a live Razorpay account.**
- About page: degree line removed.

## Inventory admin (2026-11-24)
Migration `008_inventory.sql`. Stores: **Karaikal store** (default, KKL) and **Trichy store** (TRY), editable in Admin → Store Locations.
- **Stock model:** `location_stock` holds on-hand, damaged and awaiting-inspection units per variant and store. `product_variants.stock_on_hand` always equals the sum across stores (kept in the same transaction and covered by a test). Reserved stock is global. In-transit stock comes from open transfers. Every change goes through `move()` in `src/server/inventory.ts`, which refuses anything that would push a count below zero or into reserved units, and writes a movement row (type, reason, staff, store, reference).
- **Order semantics changed:** every order now reserves stock when placed. "Shipped" takes the units from the chosen store. Cancelling before shipping releases the reservation. Returns, and orders cancelled after shipping, go to **inspection** and are never put back on sale automatically.
- **Screens:**
  - Dashboard inventory cards and stock in/out charts, each linking to a filtered list.
  - Products & Catalogue: filters, sorting, CSV import/export, product types with spec templates, variants with SKU/barcode/cost, tax rate, tags, preferred supplier.
  - Inventory: stock in, stock out, transfer and count adjustment, each with a confirmation dialog.
  - Stock Movements; Serial/IMEI lookup (unique across the store).
  - Purchase Orders: Draft, Ordered, Partially received, Received, Cancelled, with partial receiving.
  - Suppliers; Returns (inspection queue, damaged stock, write-off).
  - Reports: stock by store, valuation, movements, returns, POs by supplier, plus 9 CSV exports.
- **Roles:** Admin, Inventory Manager, Sales Staff, Read-only. Actions are hidden in the UI *and* refused on the server. Opening a page outside your role returns you to the dashboard with a message.
- **Configuration:**
  - Store name and contacts: Users & Settings.
  - Stores: Store Locations.
  - Staff and roles: Admin Users (permissions in `src/server/rbac.ts`).
  - GST: per product.
  - Currency, time zone and spec templates: `src/config/store.ts`.
- **Data:** no supplier, sales or policy data is invented. Demo products are prefixed `[DEMO]`.
- **Verified:**
  - 44/44 integration tests; production build.
  - Playwright run covering:
    - stock in with the confirmation dialog;
    - oversell refused;
    - transfer sent and received;
    - PO created and partly received;
    - return received, then marked damaged;
    - all CSV exports;
    - read-only role hiding actions;
    - no horizontal overflow on mobile.
- **Fixed along the way:** flash messages after redirects now work with `#section` links and replace old messages. The return path is limited to same-site URLs.

## Status by stage

| Stage | State |
|---|---|
| 1 Audit & stack | Done (Next.js 16.4.6, Postgres, pg + SQL migrations, vitest) |
| 2 Core commerce | Done & tested: catalogue, variants, atomic stock reservation, checkout (COD + Razorpay), coupons, order state machine, status history |
| 3 Admin | Done: dashboard (honest metric definitions), products/variants/images/specs/condition, categories/brands, inventory + movements, flash sales, orders & fulfilment, returns, customers, users/roles, audit log, reports |
| 4 Homepage & campaigns | Done: DB-driven sections, draft/preview/publish/versions/restore, scheduling; campaigns with desktop/mobile art, effects, countdown, server-side schedule, approximate impression/click counts |
| 5 Notifications & tracking | Done & tested with fake/log providers: outbox, worker, retries/dead-letter/manual retry, Resend/MSG91/WhatsApp adapters, WhatsApp status webhook, HMAC tracking links. **No real provider verified** (no credentials). |
| 6 DR Assist & support | Done: Claude tool-use assistant (search, details, compare, own orders, policies, store info, tickets), fallback mode, rate limit + daily cap, usage log; tickets with staff replies; repairs. **AI path not exercised live** (no API key in build env); fallback path tested. |
| 7 Signature features | Done: comparison (≤4, diff highlight), refurbished store with evidence fields, PC builder (pass/fail/unknown), wishlist, recently viewed, price-drop & back-in-stock alerts, reviews with verified-purchase, loyalty earn/reverse/admin adjust |
| 8 Security & optimisation | Done for scope: see README security notes; npm audit = 0 |
| 9 Testing & handover | 30/30 integration tests pass; Playwright E2E (desktop + iPhone 13) passes with 0 console errors and no horizontal overflow |

## Admin Control Center (Nov 2026)
Three admins with Login IDs (Super Admin / Stock Admin / Analyst), Argon2id, forced temporary-password change, TOTP 2FA with recovery codes, lockout, login history + alerts, session revocation, per-person permission grants, append-only activity & sign-in logs, realtime stock refresh (LISTEN/NOTIFY + SSE), Stock Update page (in/out/damaged/transfer/correction/bulk CSV), in-store Sales with invoices, cancel and partial refunds, Purchase invoices with duplicate protection, private invoice files and supplier payments, Expenses, Business Analysis and Financial Reports with date ranges and Excel/CSV/PDF downloads.

Verified: 77 automated tests (incl. 10 parallel sales on 5 units → exactly 5 succeed, stock 0; replayed 2FA code refused; audit UPDATE/DELETE rejected; lockout; customers refused at admin sign-in), production build, and a browser run with all three admins signed in at once (forced change, per-role sidebars and denials, live refresh on another admin's screen, sale + cancel, report downloads, 2FA sign-in, mobile layout).

## Customer OTP sign-in, stepped checkout, dual-brand invoices (Nov 2026)
OTP sign-in by email or mobile (hashed codes, expiry, cooldown, attempt and rate limits), guest cart + wishlist merge, mobile-only accounts, stepped checkout with saved progress and a confirmation page, retry after a rejected payment, admin customer workbook (.xlsx, audited). Dual-brand GST invoicing: category → company routing (fixed 52 computer products that were recorded under DR MOBILES), per-company yearly numbering, CGST/SGST/IGST by place of supply, immutable stored A4 PDFs, credit notes and cancellation with audit trail, WhatsApp Cloud API + Gmail API delivery with honest statuses and retries, admin Invoice Management and Company & GST Settings, customer invoice downloads.

Verified: 93 automated tests; production build with no warnings; browser run on a separate test database (guest wishlist → OTP wrong/right code → checkout validation and reload → mixed order → admin confirms payment → DRM + SSC invoices → PDF download (owner only) → payment rejection and retry → workbook export (admin only) → sign-out), plus mobile layout checks.
Not verified (needs credentials): real WhatsApp and Gmail sends, real SMS/email OTP delivery.

## Known gaps / next steps (priority order)
1. **Credentials & approvals** (owner): Razorpay, Resend + verified domain, MSG91 + DLT templates, WhatsApp templates, Anthropic key. Then run one real test order per channel in sandbox/test mode.
2. **Business content** (owner): phone/address/GSTIN/shipping fee in Settings; write & approve all policies; condition-grade definitions; real products and photos.
3. Loyalty **redemption** at checkout (earning, reversal and ledger exist; redeem not built).
4. Password reset by email (needs email provider); customer-facing support-ticket conversation view (staff replies are emailed as a notice only).
5. Razorpay refund API call (refunds are recorded, not executed); courier API integration.
6. "Frequently bought together" (needs related-accessory data or order co-occurrence); QR codes for tracking links; CSV import/export for products; drag-and-drop reordering (up/down buttons exist).
7. Object storage for uploads (S3/R2) and image resizing; CSP header for the whole site.
8. Repair-status notifications to customers; SEO: category landing copy, per-category metadata.

## Verification commands
```bash
npm run lint && npm test && npm run build
```

## Accessories catalogue + AI Smart Assistant (2026-11-25)
- Migration `016_accessories_assistant.sql`: accessories categories (Back Cases, Mobile Displays, Headphones and the rest of the requested menu; existing ones kept/renamed), accessory columns on products (compat_brand, compatible_models[], subtype, material, connectivity, battery_life, noise_cancelling, display_type, display_quality, with_touch), `products_display_honesty` trigger, `device_models`, `coupons.show_in_assistant`, `settings.assistant`, assistant records (`assist_conversations`, `assist_messages`, `assist_searches`, `assist_faqs`).
- Storefront: category cards on /c/accessories, accessory filters, compat line + display-quality badge on cards, accessory details + quality note on product pages, WhatsApp enquiry button (src/lib/whatsapp.ts; hidden when no number).
- Admin: Accessory details section in the product form, Brands & Mobile Models page, AI Assistant page (analytics, conversations + detail, FAQs, settings, Business AI), coupon “Show in AI assistant”.
- Customer assistant (src/server/assist.ts, /api/assist, DrAssist.tsx): two-division routing, accessory compatibility, stock, offers, delivery, own orders/invoices/warranty, cart add/view, FAQs/policies, human escalation (support ticket), photo search, EN/Tamil, voice, 12 quick actions, feedback.
- Admin BI (src/server/admin-assist.ts, /api/admin/assist): fixed report tools; profit only with finance.view; audited.
- Tests: tests/accessories-assistant.test.ts (106 total passing). Build passes. Browser-checked accessories cards/category pages, chat widget (fallback mode, no API key) and all admin assistant tabs.
- Not done / needs owner: real accessory products, photos and prices; WhatsApp number in Store Settings; `ANTHROPIC_API_KEY`; AI answers with a real key were not exercised in this environment.

## Payment gateway removed (2026-11-25)
The dynamic UPI QR gateway (commit 1bdaf6d) was removed at the owner's request (revert 44c0c99); its database changes were rolled back on the dev and demo databases. Payments remain "UPI QR verified by the store".

## Customer engagement master prompt (2026-11-26)
- Migration `017_customer_engagement.sql`: `user_notifications` (bell), `communication_prefs.topic_prefs`, price-alert baseline/target (target optional), `stock_alerts.unsubscribed_at`, `product_360_media`, `product_images.colour/angle`, `recently_viewed`, `customer_addresses`, loyalty (reasons, `orders.loyalty_points_redeemed/loyalty_discount_paise`, `loyalty_campaigns`), support tickets (statuses, categories, business, product, preferred contact, first-response/resolved/closed times, `ticket_sequences`, `ticket_attachments`).
- Code: `src/server/notify/inbox.ts` + engine changes (topics, preferences, `user.notice`, `stock.low`, guest ticket emails); `runPriceAlerts` rewrite; `src/server/loyalty.ts` rewrite (+ checkout redemption in `orders.ts`, welcome bonus in OTP/registration); `src/server/support.ts` rewrite; `MediaViewer.tsx`; `RecentlyViewed.tsx` + `/api/recent`; account layout and pages; admin `/admin/alerts`, `/admin/loyalty`, `/admin/support` (+ report), product 360° section.
- Mapping to the requested tables: product_360_media ✓; price_history (existing, admin-recorded); price_alerts ✓; wishlists ✓; loyalty_wallets → balance is derived from `loyalty_ledger` (= loyalty_transactions); back_in_stock_subscriptions → `stock_alerts`; recently_viewed ✓; support_tickets ✓; support_ticket_messages → `ticket_messages`; notifications → `notifications` (outbound) + `user_notifications` (in-site); notification_preferences → `communication_prefs.topic_prefs`; inventory → `product_variants` + `location_stock`; stock_movements ✓; admin_users → `users` with staff roles; audit_logs ✓.
- Tests: `tests/engagement.test.ts` (11). 117 total passing. Test uploads now go to a temp dir (vitest env). Build passes. Browser-checked: account pages (desktop/phone), price alert, address, preferences, ticket with photo (owner can download, guest can't), admin alerts/loyalty/support/report, 360° upload + viewer (zoom, drag, keys, touch swipe, full screen).
- Not done / needs owner: real product photos and 360° sets; loyalty switched off until rules are set; WhatsApp templates; worker must run in production; automated backups are a hosting task (Postgres provider / pg_dump schedule) — not set up here.

## TechVerse 360° (2026-11-26)
- Logic `src/lib/journey.ts` (missions, questions, spec parsing, scoring, three picks, compare verdict); server `src/server/journey.ts` (catalogue candidates, options, accessories); APIs `/api/journey/{options,recommend,accessories,product}`; UI `src/components/journey/*` + `/techverse`; home `TechverseHero.tsx`; compare verdict; `Unboxing.tsx` on the confirmation page (paid only).
- Tests: `tests/journey.test.ts` (6). 123 total passing. Build passes. Browser-checked on desktop and phone (iPhone 13): hero, 7 missions, questions, reveal, explore, add to cart, accessories, cart totals, checkout link, back, reload restore; unboxing (once, skippable, not under reduced motion). Fixed a cart-totals race found in testing.
- Reused, not rebuilt: PC builder (compatibility checks), order tracking timeline, loyalty wallet, support tickets (Tech Care), UPI QR checkout with store verification, price/stock alerts, 360° viewer.
- Not done / needs owner: true 3D models (need real assets), richer product specs, a real AI key for the assistant (rename it "TECHVERSE AI" in Admin → AI Assistant settings if wanted).

## Direct UPI checkout hardening (2026-11-26)
- Already in place and reused: server-side amount, unique order number, per-order QR, expiry, cancel, "I've paid" with optional UTR, admin confirm/reject, one UTR per payment.
- Added: Copy UPI ID; "Open a UPI app" only on phones; clearer approve-in-your-app steps and PIN/OTP warning; registered account name shown (`accountName`); customer can switch to another configured UPI ID (server validates the id; tampering refused); admin must enter the amount received (mismatch refused); reject reasons; re-used/duplicate reference checks and flags; admin warned when several UPI IDs were shown. Migration `018_upi_payee_names.sql` sets QR name “DR MOBILES & S.S COMPUTER”.
- Tests: 3 new in `tests/payments.test.ts` (126 total passing). Build passes. Browser-checked on desktop and phone (Pixel 7): QR, copy, app link payload, switching UPI ID, tamper attempt (400), "I've paid" → awaiting verification, admin confirm. Test data removed from the demo DB (audit entries are append-only and remain; the test admin account is deactivated).
- Not done / needs owner: a ₹1 live test to each UPI ID from a real phone (QR scanning by real UPI apps can't be tested here); the static preview still uses a demo QR, not your real UPI ID, so no one pays for a demo order.

## PIN code auto-fill (2026-11-26)
- `src/data/pincodes.json` (19,486 PINs; district/state from current data, post-office areas as town suggestions) built by `scripts/build-pincodes.py`; `src/server/pincode.ts`; `/api/delivery` now also returns `place`; checkout form and *My addresses* (`PincodeAutofill.tsx`) fill state, district, city; optional `district` on order addresses and `customer_addresses.district` (migration 019); `placeLine()` shows it on confirmation, tracking, admin order/invoice and PDF invoice.
- Tests: `tests/pincode.test.ts` (4). 130 total passing. Build passes. Browser-checked desktop + phone: fill, PIN change, typed city kept, unknown PIN, saved address. Test data removed.
- Note: delivery is still offered to any valid-looking PIN (existing all-India setting); unknown PINs aren't blocked.

## iPhone showroom (2026-11-26)
- `scripts/seed-iphones.ts` (5 models, 60 colour/storage lines, owner's photos, Apple India prices/specs verified 26 Nov 2026, stock 0); `/iphone` page; nav link; `EmiEstimate.tsx` in the buy box; photo angles Front & back / Side / Lifestyle / All colours; 360° up to 120 frames (migration 020); server-action upload limit 40 MB (was Next's 1 MB default, which blocked real photo uploads).
- 130 tests pass; build passes; browser-checked /iphone and iPhone 18 Pro page on desktop (1440) and iPhone 13: prices per storage, EMI, no broken images, no errors.
- Not done: iPhone 17 Pro / Pro Max (no verifiable official price); real stock; extra photos per model (one owner photo each); 360° sets.

## Real iPhone photos + error sweep (2026-11-26)
- 20 real photos from Wikimedia Commons (CC BY-SA 4.0 / CC BY 4.0 / CC0), each checked by eye for model and colour, resized and stripped of camera metadata: `assets/product-photos/` + `CREDITS.md`, added by `scripts/seed-iphone-photos.ts`; credits stored per photo (`product_images.credit/source_url`, migration 021) and shown under the gallery; each colour option opens its own photo. Apple/Google images were not used (copyright).
- iPhone 18 Pro / Pro Max: 10 units per colour/storage (`scripts/stock-in-iphone18.ts`, stock-in movements + audit).
- Preview sweep: 130 pages on desktop + phone — 0 page errors, 0 broken images, 0 dead links, 0 overflow; fixed TechVerse Restart and Compare "Add to Cart" dead ends and stale tracking-example links.

## UPI split payments (2026-11-26)
- Found in an end-to-end order test: a single QR for ₹1,89,900 to a personal UPI ID would be declined (₹1,00,000 per-payment UPI limit). Orders above the limit now get several QR codes that add up exactly to the total (`splitAmount`, `upiPayload(..., part)`), on the real site and the preview; customers and admins can enter several UTRs; each UTR still confirms only one order; admin must enter all of them.
- Tests: 131 passing (new split test). Real-site and preview pay pages checked on desktop and phone; every QR decoded to the right UPI ID, payee, amount and "part i/n".

## Cart → final confirmation → per-order QR (2026-11-26)
- Owner had no preference on a gateway, so direct UPI with store verification stays (Razorpay was removed earlier at the owner's request).
- Added: review step with customer ID and a product/SKU/qty/price table and a "Final confirm order" button; SKU in the cart; payment page Download QR (PNG per part), Print QR, Check payment status; Print receipt on the paid confirmation page (+ print stylesheet); admin order page shows the order's QR code(s) with download; admin payments filter (waiting / to verify / successful / failed / cancelled / expired) with counts. Same in the preview.
- Tests: `tests/order-qr-flow.test.ts` (6) — 137 passing. Browser: full real-site flow (two products, ₹1,66,498 → 2 QR parts), double-click = one order, downloaded QR decodes, print window, status check, refresh keeps the QR, admin QR + filters; preview flow on desktop and phone. Test data removed.

## Customer Excel, sign-in log, robustness (2026-11-27)
- Customer sign-ins (mobile/email one-time code) recorded in `login_events` (migration 022 allows `customer_signin`/`customer_signup`; found by testing — the old CHECK silently rejected them); export gains Sign-ins and Delivery Addresses sheets, District, CUST-000001 IDs; builder moved to `src/server/customer-workbook.ts` + `scripts/export-customers.ts`. Verified with a real dev-mode phone sign-in (new + returning) and an admin download.
- Removed the "Specifications as shown on Apple India's website…" note and the "Not published by Apple" RAM placeholders (RAM is simply omitted where unknown).
- Preview: removed "Cancel this order"; storage that never throws and an on-page confirm (sandboxed pages may block storage / confirm()); admin can now verify or reject a payment (was impossible for unpaid orders; also fixed a shadowed `paid` function); admin "Customer Excel" download (SheetJS) with sign-ins recorded on every preview sign-in.
- Not done: the main database still holds 18 old test orders and a demo reviewer account from earlier development — clear them before going live (owner to confirm).
