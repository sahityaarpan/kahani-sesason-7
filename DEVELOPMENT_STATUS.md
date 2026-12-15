# Verification report • 15 December 2026

**Local build and tests complete. Production approval and account setup pending.**

## Completed

- Inspected the supplied poster and reviewed the public Puzzle Zone project tree, Vite configuration and Pages workflow read-only. Initialized an independent local Git repository with main and no remote.
- Implemented bilingual registration, shared role workflow, calendar and list, validation, review, image, print, clipboard, WhatsApp draft and UTC calendar download. The supplied JPEG was used directly. The logo is displayed from the poster.
- Implemented public Worker routes, mandatory server-side verification, rate limit binding, D1 constraints and audit triggers, and the private organizer CLI. Prepared one combined GitHub verification and Pages workflow gated by PUBLISH_PAGES.
- Installed locked dependencies. Reviewed [desktop](docs/screens/desktop.png), [mobile](docs/screens/mobile.png) and [calendar](docs/screens/calendar.png) captures. Fixed a trigger row-count issue, a React scroll effect and library compatibility issues during testing.

## Executed locally on Windows

| Check | Result |
| --- | --- |
| ESLint and TypeScript | Passed |
| Vitest with local Miniflare D1 | 10 tests passed |
| Playwright using installed Chrome | 4 passed |
| Playwright using installed Edge | 4 passed |
| Playwright WebKit with touch emulation | 4 passed |
| Production Vite build | Passed. Initial JS about 89 KB gzip and registration chunk about 78 KB gzip. |
| Wrangler deploy --dry-run | Packaged locally. No deployment. |
| Wrangler local D1 migrations and independent count | 52 storyteller and 52 anchor slots, 3 January to 26 December 2027 |
| Built JS inspection | No matches for the Worker secret binding, admin token names or test fixtures checked |

The integration tests use synthetic contacts, local D1, a controlled clock, and substitutes for the external challenge and rate-limit service. They cover both roles, date bounds and cutoff, repeated seeding, contact normalization, bad input, conflicts, simultaneous submissions, idempotency, cancellation and correction constraints, CSV escaping, API privacy, origin restrictions, preflight, size limits, failed challenge and closed registration. The production SQL migrations were also applied unmodified with local Wrangler.

Each browser run covered the poster and direct links, language state, calendar and list, an availability change during entry, both confirmation flows, retry after losing a response, download initiation and disabled booked dates. Viewports included 320, 375 and 1280 CSS pixels. The browser tests use the Vite test server with a real local D1 insert for each confirmation. The production artifact was built separately.

## Remaining release checks

1. Confirm the preferred organizer contact link, 90-day retention proposal and event start as cutoff. The current contact button opens the supplied organizer website. Manual purge is required. No OTP, email or SMS is configured.
2. Approve the independent repository creation and public deployment before following [deployment](docs/DEPLOY.md). Configure D1, the actual widget, Worker secret, public variables and organizer token. The included local dist has no live API settings. Rebuild with the real public values.
3. Exercise the real Cloudflare widget, rate limiting, authenticated REST administration, production CORS, GitHub Actions and Pages delivery in an approved environment. No cloud resources, private tokens or live participant records were used here.
4. Verify actual Android Chrome, iPhone Safari, Samsung Internet and WhatsApp in-app browsers. WebKit emulation does not certify those devices. Check screen readers, print, calendar import, clipboard and WhatsApp handoff on devices. A formal WCAG audit and a timed user study are outstanding.
5. Keep production closed until approved. Refer to [organizer operations](docs/ORGANIZER.md) for controls, exports, correction, cancellation and deletion.
GitHub Pages target updated to the exact requested path, https://sahityaarpan.github.io/kahani-sesason-7/#home. Production deployment requires access to the sahityaarpan owner and Cloudflare configuration.
