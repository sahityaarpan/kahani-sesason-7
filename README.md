# कहानियाँ – भाव की दुनिया

Hindi-first registration for Sahitya Arpan Dubai, Season 7, every Sunday in 2027 at 21:00 India / 19:30 UAE. The official supplied JPEG remains unchanged. The header shows the poster’s circular logo through CSS. No new QR code or contact address was created.

[Deployment instructions](docs/DEPLOY.md) · [Organizer operations](docs/ORGANIZER.md) · [Notification setup](docs/NOTIFICATIONS.md) · [Verification and outstanding work](DEVELOPMENT_STATUS.md)

[Desktop](docs/screens/desktop.png) · [Mobile](docs/screens/mobile.png) · [Calendar](docs/screens/calendar.png)

## Local review in VS Code

Open only this folder. Use Node 22.18 or a compatible recent Node 22 release with npm, Git and Chrome on Windows. In a fresh copy run `npm.cmd ci`. The working folder already has dependencies. For the quickest private review, use the isolated browser test server.

```powershell
node tests/server.mjs
```

Open [home](http://127.0.0.1:5178/kahani-sesason-7/#home), [storyteller](http://127.0.0.1:5178/kahani-sesason-7/#storyteller) or [anchor](http://127.0.0.1:5178/kahani-sesason-7/#anchor). This server is for viewing and automated tests only. Its in-memory D1 starts open, uses a fixed test date and resets on restart. Only Playwright supplies a synthetic challenge, so manual review stops at verification. Use synthetic details only. Stop with Ctrl+C. For manual end-to-end testing with a real widget follow the local section in the deployment guide.

```powershell
npm.cmd run lint
npm.cmd run check
npm.cmd test
npm.cmd run e2e
npm.cmd run build
npx.cmd wrangler deploy --dry-run --config backend/wrangler.jsonc
```

## Design and data

- React HashRouter reads the bare hashes from the brief. Only the language preference uses local storage. Navigating away or reloading clears unsaved form data. The form opens privacy in a new tab.
- The Worker accepts JSON of up to 8 KiB. It checks schema, IP rate limit, challenge hostname and action. It never logs the payload. CORS allows only the specified Pages origin, plus loopback during local development. All projects under that hostname share the origin. CORS is not authentication.
- D1 holds the authoritative slots and registrations. Continue places a five-minute hold on the selected role and Sunday. Other visitors see that slot as temporarily unavailable. Going back releases the hold, and expiry returns the participant to date selection with any entered details preserved. An insert trigger checks the global switch, block and event cutoff in the same statement. Partial indexes protect each role slot, normalized email and international phone across both roles. Names alone never identify a duplicate. There is no OTP. A person using two different pairs of contacts can evade these checks.
- A random key and normalized payload digest bind retries to the original submission. A retry needs fresh bot verification. After an uncertain connection, retry on the same review screen. Reloading or editing discards the key. Public responses never return contact details.
- The event starts at 15:30 UTC. The registration cutoff is that instant. Calendar downloads have no end time. Gmail and Google Calendar send booking messages and invitations once authorized. Gmail and opted-in WhatsApp reminders are scheduled five days before the event. WhatsApp opens a draft without name, reference, phone or email to avoid personal data in URLs. The downloaded image and clipboard text include the participant name and reference.
- The Worker hosts a private organizer schedule and native Excel download. The local tool still supports organizer edits through the Cloudflare D1 API. The CLI reads live data from Cloudflare. Local CSV files belong outside this project.
- The production workflow uploads only `dist`. The test harness is separate from both production entry points. Do not upload the entire project as a static site.