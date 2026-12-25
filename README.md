# Supplier Screening & Brand Intelligence Tool

Screens and validates suppliers for an Amazon US wholesale business.

## Run it

Create a file named `.env` in this folder with your own sign-in (it is never uploaded to git):

```
ADMIN_USER=your-username
ADMIN_PASSWORD=a-long-password
```

Then double-click `Start app.cmd`, or:

```
npm install
npm start
```

Then open http://localhost:4173. Needs Node 22.9 or newer. Run the tests with `npm test`.

## Put it online with Netlify

`netlify.toml` holds all build settings, so leave the build fields in Netlify empty.

1. In Netlify, import this GitHub repository.
2. Under Project configuration, Environment variables, add `ADMIN_USER` and `ADMIN_PASSWORD`. Use a long password that is not used anywhere else.
3. Deploy. If the site was already deployed, choose "Trigger deploy" so the new variables are used.
4. To bring your data across, open Scoring & credibility in the app on your computer, choose "Download backup", then restore that file on the same page online. The two copies are separate from then on.

Data, run progress and sign-in limits are kept in Netlify Blobs, which needs no setup. Scans run in a background function for up to 15 minutes. Changing the password signs everyone out.

Netlify gives every site its own Claude key and charges its use to your credits, so Claude research is off there. Set `USE_CLAUDE` to `1` to turn it on. To pay through your own Anthropic account instead, also set `ANTHROPIC_API_KEY`.

## Two research modes

**Public lookups (default, free).** Crawls the supplier's public pages (it follows robots.txt and never logs in) and checks domain records, VIES, Companies House, the global LEI register, SiteJabber, OpenStreetMap, brands' own websites and web search results.

**Claude research (optional).** Adds sourced web research to each scan and validation. Add this to `.env`, then restart:

```
ANTHROPIC_API_KEY=your-key
```

`ant auth login` also works (CLI: https://platform.claude.com/docs/en/cli-sdks-libraries/cli/quickstart). It uses Claude Opus 5.6, which needs 30-day data retention on your Anthropic organization, with server-side fallback on refusals. Runs are billed to your API account. Each can be switched off with the "Include Claude research" box.

## What cannot be automated

These come back as **Unverified** with a link. Look them up, then use "Change result" to record what you found; it is kept on every re-run.

- Google Reviews, Trustpilot scores and BBB grades, unless they show in search results
- US Secretary of State filings, apart from companies in the LEI register
- D&B Paydex, which is a paid report
- Brand dealer locators that work by search or map
- Sites that block automated reading. Paste the brand list instead.

## Where things are

Each feature has its own folder, so one can be changed without touching the others.

| Feature | Server side | Screen |
|---|---|---|
| Supplier screening | `features/screening/` | `public/features/screening.js` |
| Portfolio brands | `features/brands/` | `public/features/brands.js` |
| Supplier validation | `features/validation/` | `public/features/validation.js` |
| History and pipeline | part of screening | `public/features/history.js` |
| Scoring settings | part of screening | `public/features/scoring.js` |
| Waiting room and games | `shared/jobs.js` (Netlify: `shared/netlify.js`) | `public/features/waiting.js`, `public/games.js` |

Files you are most likely to edit:

- `features/screening/import-rules.js`: tariffs, and which categories you only buy from US suppliers. Rates change often, so review this file regularly and update `RULES_CHECKED`.
- `shared/knowledge.js`: categories, reference brands, regions.
- `features/screening/scoring.js`: brand score, "can we take it" answer, verdict, credibility.
- `features/validation/report.js` (the 16 checks and rules) and `features/validation/run.js` (how evidence is gathered).

`shared/` holds code used by more than one feature. `data/db.json` is your saved data. Back it up.

The brand reference list (gating, IP and origin flags) is a starting point, not live Amazon data. Confirm gating in Seller Central.

On your computer the app only answers to that computer. `server.js` runs it there and `netlify/functions/` runs it on Netlify; both use `shared/app.js`.
