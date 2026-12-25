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

For Groq research, also add `GROQ_API_KEY` in the same place, then deploy again.

## Two research modes

**Public lookups (default, free).** Crawls the supplier's public pages (it follows robots.txt and never logs in) and checks domain records, VIES, Companies House, the global LEI register, SiteJabber, OpenStreetMap, brands' own websites and web search results.

**Groq research (optional).** Adds sourced web research to each scan and validation. Create a key at https://console.groq.com/keys, add it to `.env`, then restart:

```
GROQ_API_KEY=your-key
```

The app finds the pages with its own free search and sends Groq short numbered extracts, one small request per run (about 2,000 to 4,000 tokens). It uses `openai/gpt-oss-120b`; set `GROQ_MODEL` to use another model that supports strict structured outputs.

Groq only fills gaps the public lookups left open. Every finding needs a quote that the app then looks for in the extract; without it the finding is dropped. Groq never removes a brand or decides brand authorization, Amazon presence or a brand's country. Public supplier details and page extracts are sent to Groq; your notes are not. When a usage limit is reached the run continues on public lookups and says so. Each run can switch it off with the "Include Groq research" box.

**Same company only.** A search result counts only when it shows the supplier's website, phone number, or full name with its town or postcode (`shared/identity.js`). A listing with just a similar name stays Unverified, with its link.

**Quick search.** Press Ctrl K to jump to any supplier, validation, wanted brand or page.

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
- `features/validation/report.js` (the 17 checks and rules), `features/validation/run.js` (how evidence is gathered) and `features/validation/portfolio.js` (which of the supplier's own brands are checked).

`shared/` holds code used by more than one feature. `data/db.json` is your saved data. Back it up.

The brand reference list (gating, IP and origin flags) is a starting point, not live Amazon data. Confirm gating in Seller Central.

On your computer the app only answers to that computer. `server.js` runs it there and `netlify/functions/` runs it on Netlify; both use `shared/app.js`.
