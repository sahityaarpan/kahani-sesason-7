# Windows deployment guide

Publishing requires organizer approval. No new GitHub repository, Cloudflare account resources, domain or paid service is needed to review the source. Keep the production switch closed until release review. Use a separate staging D1 and widget for rehearsal. Never put synthetic participants in production.

## 1. Prepare VS Code and the accounts

Open the kahaniyan-2027 folder in VS Code. Choose Terminal → New Terminal → PowerShell. Check the directory before running Git. Use Git for Windows, Node.js 22.18+ on the Node 22 line and Chrome.

```powershell
Get-Location
node --version
git --version
npm.cmd ci
npm.cmd run check
npm.cmd run lint
npm.cmd test
npm.cmd run e2e
```

Sign up at [Cloudflare](https://dash.cloudflare.com/) and verify your email. Stay on Workers Free, D1 Free and free Turnstile. Decline any upgrade. Under Workers & Pages reserve a workers.dev subdomain if prompted. Use MFA on both accounts. Follow [Cloudflare D1 setup](https://developers.cloudflare.com/d1/get-started/) for the account screens. Run the interactive login and approve your own account in the browser.

```powershell
npx.cmd wrangler login
npx.cmd wrangler whoami
```

## 2. Create D1 and verify the calendar

Only after authorization to create remote resources, run the following once. Copy the returned database ID into the existing database_id field in backend/wrangler.jsonc. Keep the binding named DB. If Wrangler offers automatic edits, avoid adding a second binding. The database ID is an identifier. Never add tokens or secret keys to this file.

```powershell
npx.cmd wrangler d1 create kahani-sesason-7
npx.cmd wrangler d1 migrations apply kahani-sesason-7 --remote --config backend/wrangler.jsonc
npx.cmd wrangler d1 execute kahani-sesason-7 --remote --config backend/wrangler.jsonc --command "SELECT role,count(*) slots,min(event_date),max(event_date) FROM event_slots GROUP BY role"
```

Check 52 per role, starting 2027-01-03 and ending 2027-12-26. Migration 0001 creates tables and defaults registration to closed. Migration 0002 seeds all 104 slots. To repair missing seeds only, run the following idempotent file. It preserves existing bookings and blocks.

```powershell
npx.cmd wrangler d1 execute kahani-sesason-7 --remote --config backend/wrangler.jsonc --file backend/migrations/0002.sql
```

## 3. Turnstile and manual local testing

In [Turnstile widget management](https://developers.cloudflare.com/turnstile/get-started/widget-management/dashboard/) create a Managed widget for sahityaarpan.github.io without path, port or protocol. Keep the public site key and secret separate. The browser sets the action to register. The Worker checks the exact hostname and action with [Siteverify](https://developers.cloudflare.com/turnstile/get-started/server-side-validation/).

For local manual testing create a different managed widget restricted to localhost. In the project folder copy the templates once. Edit .env.local so VITE_API is http://localhost:8787 and VITE_SITE_KEY is the local public key. Edit backend/.dev.vars to hold only the local TURNSTILE_SECRET. Never commit either file. Use only synthetic details.

```powershell
Copy-Item .env.example .env.local
Copy-Item backend/.dev.vars.example backend/.dev.vars
npx.cmd wrangler d1 migrations apply kahani-sesason-7 --local --config backend/wrangler.jsonc
npx.cmd wrangler d1 execute kahani-sesason-7 --local --config backend/wrangler.jsonc --command "UPDATE settings SET opened=1"
npx.cmd wrangler dev --local --config backend/wrangler.jsonc --port 8787
```

Leave this running and run `npm.cmd run dev` in a second PowerShell terminal. Use http://localhost:5173/kahani-sesason-7/#home or the port Vite prints. Both role links should work independently. Check the browser origin is localhost. Keep the local secret out of production.

## 4. Create and deploy the Worker after approval

The first deploy creates the Worker named in the configuration. Until the secret is set the registration API fails closed. Enter the production secret only in the hidden Wrangler prompt. Record the HTTPS workers.dev address Wrangler prints.

```powershell
npx.cmd wrangler deploy --dry-run --config backend/wrangler.jsonc
npx.cmd wrangler deploy --config backend/wrangler.jsonc
npx.cmd wrangler secret put TURNSTILE_SECRET --config backend/wrangler.jsonc
$api = Read-Host "Paste the HTTPS Worker URL without a trailing slash"
Invoke-RestMethod "$api/api/config"
(Invoke-RestMethod "$api/api/availability?role=storyteller").counts
(Invoke-RestMethod "$api/api/availability?role=anchor").counts
```

Expect open to be false. The URL must be the Worker origin only. If using a local production build, set these two public variables before building. GitHub Actions uses its own variables below.

```powershell
$env:VITE_API = $api
$env:VITE_SITE_KEY = Read-Host "Production public site key"
npm.cmd run build
```

## 5. Make a separate GitHub repository after approval

Sign in with an account authorized to create repositories under sahityaarpan. Choose New repository with owner sahityaarpan, name kahani-sesason-7 and visibility Public for free Pages. Leave initialization options blank. This folder already has a local main branch. If working from a ZIP without .git run `git init -b main` first. Check that the Git root ends with kahaniyan-2027. Never push to puzzle-games.

```powershell
git rev-parse --show-toplevel
git remote -v
git status --short
git add .
git diff --cached --name-only
```

Review staged files. Exclude all private data, tokens, exports, .env.local, .dev.vars and .wrangler. Only the two public example environment files should be staged. Then run the following once. Use the GitHub browser login if prompted.

```powershell
git commit -m "Build bilingual 2027 event registration"
git remote add origin https://github.com/sahityaarpan/kahani-sesason-7.git
git remote -v
git push -u origin main
```

## 6. Enable Pages in this repository only

Open repository Settings → Pages → Build and deployment → Source → GitHub Actions. Under Settings → Secrets and variables → Actions → Variables create VITE_API with the Worker URL without a trailing slash and VITE_SITE_KEY with the public Turnstile key. Do not put the Turnstile secret, Cloudflare admin token or private participant information in GitHub. Review [GitHub’s Pages workflow instructions](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages).

When approved to publish, create PUBLISH_PAGES with value yes. Under Actions choose Verify and publish Kahaniyan → Run workflow → main. Subsequent main pushes run checks and deploy while this variable stays yes. Pull requests only verify. Removing the variable stops future publishing. It does not take the current site down. The Worker is deployed separately.

## 7. Verify before opening

- [Home](https://sahityaarpan.github.io/kahani-sesason-7/#home) should show the full poster and language control.
- Open [storyteller](https://sahityaarpan.github.io/kahani-sesason-7/#storyteller) and [anchor](https://sahityaarpan.github.io/kahani-sesason-7/#anchor) directly, refresh each and compare both counts to the API. Check [privacy](https://sahityaarpan.github.io/kahani-sesason-7/#privacy).
- Test on Android Chrome, iPhone Safari, Samsung Internet and WhatsApp in-app browsers, including slow connections, text zoom and keyboard navigation. Hash links share preview metadata. Confirm the QR destination with the organizer. Check the organizer contact link supports correction and deletion requests.
- In staging, complete each role with distinct synthetic contacts and retry a duplicate. Check the downloaded image, WhatsApp draft and calendar time. In production use only approved genuine registrations. Follow [organizer operations](ORGANIZER.md) to open after acceptance. Monitor Cloudflare usage and close registration if limits are approached.

## 8. Maintenance

Update src/config/event.ts, both src/i18n files and preview metadata in index.html. Replace public/assets/event-poster.jpeg with an optimized original JPEG. If the layout changes adjust the header logo position in src/theme.css. For another year or start time also prepare a new database and migrations with corresponding SQL year, Sunday seed and UTC cutoff. Preserve the previous season securely until its retention deadline. Update repository path, language key, namespaces, tests, contact and preview URLs for a separate year. Never rewrite migrations already applied to a live database.

Run the checks after changes. Review dependency releases, run `npm.cmd outdated` and update deliberately with the lockfile. Back up D1 privately before schema changes. Close registration during maintenance. Deploy backend changes before dependent frontend changes. Roll back frontend via a reviewed Git revert and push, and use Cloudflare Worker version history for code rollback. Database changes need a separate recovery plan.