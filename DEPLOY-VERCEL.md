# Put the website online with Vercel and your GoDaddy domain

A step-by-step guide for beginners. Allow about an hour the first time. You need no programming knowledge, but you will
copy and paste a few values carefully.

**What you will set up:**

| Piece | What it does | Where |
|---|---|---|
| GitHub (private repository) | Keeps the website's files; Vercel builds the site from here | github.com |
| Vercel | Runs the website | vercel.com |
| Neon Postgres (inside Vercel) | The database: products, stock, orders, customers | Vercel → Storage |
| Vercel Blob (inside Vercel) | Stores product photos and 3D models | Vercel → Storage |
| cron-job.org | Runs background jobs every minute (emails, invoices, releasing unpaid stock) | cron-job.org |
| Resend | Sends emails, including customer sign-in codes | resend.com |
| GoDaddy | Your domain name; you point it at Vercel | godaddy.com |

> **Vercel plan:** Vercel's free *Hobby* plan is for personal, non-commercial sites. An online shop is commercial, so
> Vercel expects you to use the paid **Pro** plan (see vercel.com/pricing). You can try everything on Hobby first and
> upgrade before you start selling.

---

## Step 0 — What is in the ZIP

Unzip `drmobiles-website.zip`. You get one folder, `drmobiles`, with the whole website:

- `src/`: pages, admin panel, checkout, invoices and all other features
- `public/`, `assets/`: logos, fonts, 3D viewer files
- `db/migrations/`: builds the database tables automatically
- `db/initial/`: your current catalogue, ready to load into the new database. It holds 85 products, 162 variants,
  colours, photos, prices, stock levels, categories, homepage sections, settings and the 6 staff logins.
- `package.json`, `next.config.mjs`, `vercel.json`: the build settings Vercel reads
- `.env.example`: the list of settings (secrets) the site uses
- `README.md`: full documentation of every feature

**Left out on purpose:**
- `.env.local`, which holds your passwords and keys. Never upload it anywhere.
- `node_modules` and `.next`. Vercel creates these itself.
- Customer Excel files and customer data: accounts, orders and tickets. The new site starts with no customers and no
  orders.

---

## Step 1 — Put the files on GitHub (private)

1. Create a free account at **github.com**.
2. Install **GitHub Desktop** from desktop.github.com and sign in.
3. In GitHub Desktop choose **File → Add local repository…** and select the unzipped `drmobiles` folder.
   - It will say *"This directory does not appear to be a Git repository"*. Click **create a repository** and then
     **Create repository**.
4. Click **Publish repository**.
   - **Keep "Keep this code private" ticked.** The project contains your staff logins (their passwords are stored
     securely scrambled, but they should still stay private).
   - Click **Publish repository**.

Later, when you change files, GitHub Desktop shows the changes. Write a short summary, click **Commit to main**, then
**Push origin**. Vercel then updates the live site by itself.

---

## Step 2 — Create the Vercel project

1. Go to **vercel.com** and choose **Sign Up → Continue with GitHub**.
2. Click **Add New… → Project**, find `drmobiles` in the list and click **Import**.
   - If it isn't listed, click **Adjust GitHub App Permissions** and allow access to the repository.
3. Leave *Framework Preset* as **Next.js** and leave the build settings alone. `vercel.json` already sets them.
4. **Don't click Deploy yet.** First add the database and storage (Steps 3–4) and the settings (Step 5). If you
   already clicked Deploy, that's fine: the first build will fail. Finish Steps 3–5, then use **Redeploy** (Step 6).

> If Vercel goes straight to a deploy and shows the project page, carry on with Step 3 from the project page.

## Step 3 — Add the database (Neon Postgres)

1. In your Vercel project open the **Storage** tab, then **Create Database**. Choose **Neon** (Serverless Postgres)
   and click **Continue**.
2. For **Region**, choose **Singapore** (`ap-southeast-1`). The website runs in Singapore too (set in `vercel.json`),
   which is close to India.
3. Choose the free plan, give it a name (e.g. `drmobiles-db`) and create it.
4. When asked, **connect it to the `drmobiles` project** for *Production* and *Preview*.
   - This adds `DATABASE_URL` (and `DATABASE_URL_UNPOOLED`) to your project automatically. Don't type these yourself.

## Step 4 — Add photo storage (Vercel Blob)

1. In the same **Storage** tab choose **Create Database → Blob**.
2. Name it (e.g. `drmobiles-photos`). If asked for the access type, choose **Public**. Product photos are meant to be
   seen by everyone; private files such as supplier bills and ticket attachments are kept in the database instead.
3. Connect it to the `drmobiles` project. This adds `BLOB_READ_WRITE_TOKEN` automatically.

## Step 5 — Add the settings (environment variables)

Open **Settings → Environment Variables**. For each line below, type the **Key**, paste the **Value**, leave all
environments ticked and click **Save**.

You received a separate file, **`vercel-secrets.txt`**, with freshly made random values for the first four. Keep that
file private and don't put it on GitHub.

| Key | Value |
|---|---|
| `TRACKING_LINK_SECRET` | from vercel-secrets.txt |
| `OTP_SECRET` | from vercel-secrets.txt |
| `TOTP_ENC_KEY` | from vercel-secrets.txt |
| `CRON_SECRET` | from vercel-secrets.txt |
| `RESEND_API_KEY` | from Resend (Step 9); you can add it later |
| `EMAIL_FROM` | e.g. `DR MOBILES + S.S. COMPUTERS <orders@yourdomain.com>` (after Step 9) |
| `EMAIL_REPLY_TO` | your support email, e.g. `support.drmobiles@gmail.com` |
| `ANTHROPIC_API_KEY` | *optional*: turns on the DR Assist chat |

Leave `APP_BASE_URL` out for now. The site uses its `….vercel.app` address until your domain is connected (Step 8).
Don't add `TZ`: the site already uses Indian time.

WhatsApp, SMS (MSG91) and Gmail invoice settings are optional. `.env.example` and `README.md` explain each one, and
you can add them at any time and then redeploy.

**Never** change these values later without a reason:
- If `TOTP_ENC_KEY` changes, staff must set up two-step sign-in again.
- If `TRACKING_LINK_SECRET` changes, old tracking links stop working.

## Step 6 — Deploy

1. Open the **Deployments** tab. On the latest deployment click **⋯ → Redeploy**, or click **Deploy** if you haven't
   deployed yet.
2. Wait 2–4 minutes. On this first build the site automatically:
   - creates all database tables,
   - loads your catalogue, settings and staff logins from `db/initial` (only into an empty database, so it never
     overwrites anything later),
   - uploads the product photos to Blob storage.
3. When it says **Ready**, click **Visit**. Your shop opens at an address like `drmobiles-xxxx.vercel.app`.

**Check:**
- the homepage, the iPhone page and a product page with photos;
- `/admin-login`: sign in with your usual staff Login ID and password (e.g. `DRM-OWNER-01`).

> **Two-step sign-in was switched off for staff during the move**, because the old authenticator codes were locked to
> the old server's key. After signing in, open **Admin → My Profile** and turn two-step sign-in
> on again for each staff account.

If the build fails, open the failed deployment and read the red lines near the bottom of **Build Logs**. The most
common cause is a missing setting from Step 3–5. Add it and redeploy.

## Step 7 — Background jobs every minute (cron-job.org)

Some work happens in the background: sending order emails and notifications, issuing invoices, releasing stock from
unpaid orders, price-drop alerts. Vercel's built-in schedule (already in `vercel.json`) runs once a day on Hobby, so use
the free cron-job.org to run it every minute:

1. Sign up at **cron-job.org** → **Create cronjob**.
2. **URL:** `https://YOUR-SITE/api/cron/jobs`. Use the vercel.app address now, and change it to your domain after Step 8.
3. **Schedule:** every 1 minute.
4. Open **Advanced → Headers** and add a header:
   - Key `Authorization`
   - Value `Bearer ` followed by your `CRON_SECRET`, for example `Bearer AbC123…`. Note the space after *Bearer*.
5. Save, then click **Test run**. You should see status **200** and a short reply starting with `{"ok":true`.
   - **401** means the header value doesn't exactly match `CRON_SECRET`.

(On the Pro plan you may instead change the schedule in `vercel.json` to `"* * * * *"`.)

## Step 8 — Connect your GoDaddy domain

**In Vercel:**
1. Open **Settings → Domains**, type your domain (e.g. `drmobiles.in`) and click **Add**.
2. Choose the recommended option: add both `drmobiles.in` and `www.drmobiles.in`, with one redirecting to the other.
3. Vercel now shows the DNS records it needs. Usually these are:
   - an **A** record for `@` (the bare domain), and
   - a **CNAME** record for `www`.

   Keep this page open. **Copy the exact values Vercel shows you**, because they can differ between projects.

**In GoDaddy:**
1. Sign in → **My Products** → next to your domain click **DNS** (or *Manage DNS*).
2. **A record, Name `@`:**
   - If one already exists (often pointing to *Parked* or a GoDaddy IP), click the pencil ✎ to edit it. Otherwise
     click **Add New Record → A**.
   - Set **Value** to the IP Vercel showed and leave TTL at the default.
   - Delete any *other* A records for `@`.
3. **CNAME record, Name `www`:** edit the existing one (it often says `@`) or add a new one. Set **Value** to what
   Vercel showed, e.g. `cname.vercel-dns.com`.
4. If **Forwarding** is set up for the domain in GoDaddy, remove it.
5. Leave the nameservers as GoDaddy's.

**Back in Vercel**, wait until both domains show **Valid Configuration**. This usually takes 5–30 minutes and
occasionally up to 48 hours. Vercel then sets up the secure padlock (HTTPS) by itself.

**Finally:**
1. Add the setting `APP_BASE_URL` = `https://www.drmobiles.in` (your main address, with no `/` at the end). This is
   used in emails, QR codes and tracking links.
2. Redeploy (Deployments → ⋯ → Redeploy).
3. Change the cron-job.org URL to your domain.

## Step 9 — Emails (Resend)

Customers sign in with a code sent by email, so set this up before you open the shop.

1. Sign up at **resend.com** → **Domains** → **Add Domain** → enter your domain.
2. Resend shows a few DNS records, usually TXT and MX. Add each one in **GoDaddy → DNS → Add New Record**, exactly as
   shown. Then click **Verify** in Resend.
3. In Resend → **API Keys**, create a key and paste it into Vercel as `RESEND_API_KEY`.
4. Set `EMAIL_FROM` to an address on your domain, e.g. `DR MOBILES + S.S. COMPUTERS <orders@drmobiles.in>`.
5. Redeploy, then test by signing in as a customer on the live site.

## Step 10 — Before you open the shop

- [ ] **Admin → Stock Management:** check the stock numbers. They were copied from your computer's database.
- [ ] **Admin → UPI Payments:** check the UPI ID and names, then make a ₹1 test payment from another phone.
- [ ] **Admin → Company & GST Settings:** check GSTINs, addresses and invoice details.
- [ ] Place one test order end to end. Then cancel it, or mark it as a test, from the admin panel.
- [ ] Turn two-step sign-in back on for every staff account (each person: Admin → My Profile).
- [ ] Remove the staff accounts you no longer use (Admin → Admin Management).

---

## Everyday questions

**How do I update the site?** Change the files, then in GitHub Desktop click **Commit to main** and **Push origin**.
Vercel rebuilds and publishes in a few minutes. Database changes (migrations) run automatically during the build.
Your products, orders and customers are never replaced.

**Where is my data?** Products, orders, customers, invoices and private files are in the Neon database. Photos are in
Vercel Blob. Both are under your Vercel project's **Storage** tab. Neon keeps automatic restore points; check its
dashboard for your plan's history length.

**Can I go back to a previous version?** Yes. Open **Deployments**, then **⋯ → Promote to Production** on an older,
working deployment.

**Large uploads:** Vercel limits a single request to 4.5 MB. The site works around this for uploads by sending files
straight to Blob storage, so admin photo, 3D model and bill uploads work as before (up to 40 MB per file for staff).
Downloading a *private* file larger than about 4 MB (for example a big scanned supplier bill) from the admin panel can
fail on Vercel. Keep scans under 4 MB.

**Running on your own computer or a normal server** still works exactly as before. See `README.md` → *Local
development*. Without `BLOB_READ_WRITE_TOKEN` the site stores files in `storage/` as it always did.
