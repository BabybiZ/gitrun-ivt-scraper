# AGENTS.md

This file is the source of truth for the `gitrun_ivt_scraper` repository.

## Project Overview

This is a standalone Node.js scraper repo for collecting the GC gold futures price from Investing.com.

The intended production flow is:

1. Fetch `https://www.investing.com/commodities/gold`.
2. Extract the visible gold futures contract, visible series label, and price data.
3. Confirm that the GC / `Real-time derived` path is available.
4. Print a structured JSON scrape result.
5. Append the result to Google Sheets using a Google Service Account JSON key when Sheets environment variables are set.
6. Run automatically from GitHub Actions on a schedule.

This repo exists so the scraper can run outside a local desktop environment, be pushed to GitHub, and execute from `ubuntu-latest` without a browser, API server, database, or frontend.

## Technical Boundaries

- Node.js script only.
- No API.
- No database.
- No frontend.
- No browser automation.
- Use `curl` only for page fetching.
- Designed for GitHub Actions on `ubuntu-latest`.
- Google Sheets writing is implemented as an optional post-scrape push.
- Failures must be logged clearly and must not crash silently.

## Current Files

### `scrape_gold_future.js`

The only implemented scraper script.

Current behavior:

- Uses Node.js `child_process.execFileSync`.
- Calls `curl.exe` on Windows or `curl` on Linux/macOS with browser-like request headers.
- Fetches the Investing.com gold commodity page.
- Parses the embedded `__NEXT_DATA__` JSON.
- Reads commodity data from `props.pageProps.state.commodityStore.instrument`.
- Extracts the visible series label from the returned HTML.
- Extracts the visible contract heading, such as `Gold (GCM6)`.
- Extracts the displayed price from `data-test="instrument-price-last"`.
- Finds the `GC` relative instrument option in the embedded state.
- Optionally appends a row to Google Sheets through `googleapis` when `GOOGLE_SERVICE_ACCOUNT_JSON` is set.
- Prints a JSON response to stdout.
- On error, prints a JSON error object to stderr and exits with code `1`.

### `ivt_scrape_context.md`

Historical context and handoff notes from the original local scraper work.

It records:

- Original scraping goal.
- Why browser automation was not used.
- Cloudflare blocking observed in Playwright.
- The reason the implementation uses direct HTTP fetch via curl.
- The current local usage steps.
- Known limitations of the current implementation.

Some paths inside this file refer to the older local folder name `IVT_SCRAPE`; the current repo folder is `gitrun_ivt_scraper`.

### `.gitignore`

Ignores generated/local artifacts:

- `.playwright-cli/`
- `node_modules/`
- `*.log`

### `.playwright-cli/page-2026-04-18T06-24-33-472Z.yml`

Captured Playwright page snapshot from earlier browser testing.

It shows Investing.com returning a Cloudflare security verification page instead of the real gold page content.

This is historical evidence only. The current repo plan does not require Playwright.

### `.playwright-cli/console-2026-04-18T06-24-32-142Z.log`

Captured Playwright console log from earlier browser testing.

It contains repeated `403` and Cloudflare challenge-related messages from browser access to Investing.com.

This is historical evidence only. The current repo plan does not require Playwright.

### `package.json`

Defines the Node.js package metadata, the `npm run scrape` command, and the planned runtime dependency on `googleapis`.

### `package-lock.json`

Locks the exact npm dependency tree used by GitHub Actions. This file should be committed so the workflow can use `npm ci`.

### `.github/workflows/scrape.yml`

GitHub Actions workflow for scheduled and manual scraper runs on `ubuntu-latest`.

Current schedule is `0,30 2-8 * * 1-5`, which runs every 30 minutes from 02:00 through 08:30 UTC on weekdays.

### `.env.example`

Example local environment variable file showing the three supported Google Sheets variables.

### `README.md`

Operator-facing setup and usage documentation for Google Sheets, GitHub Secrets, local testing, output columns, cron timing, and curl platform behavior.

## Data Flow

Current implemented flow:

1. `scrape_gold_future.js` defines the Investing.com gold URL.
2. The script calls `fetchHtml()`.
3. `fetchHtml()` executes `curl.exe` on Windows or `curl` on Linux/macOS with browser-like headers and returns HTML.
4. `parseNextData(html)` extracts and parses the page's `__NEXT_DATA__` JSON.
5. The script reads `commodityStore.instrument` from the parsed page state.
6. The script reads current price data from `instrument.price`.
7. The script reads selector options from `instrument.relatives.relatives`.
8. `parseVisibleSeries(html)` extracts the visible series label from HTML.
9. `parseDisplayedContract(html)` extracts the visible contract heading from HTML.
10. `parseDisplayedPrice(html)` extracts the visible price from `data-test="instrument-price-last"`.
11. The script finds the embedded relative instrument where `symbol === "GC"`.
12. The script builds a JSON response.
13. If the visible series is not `Real-time derived`, the script marks `switchedToGc` as `true`, adds a note, and uses the GC relative price from embedded state as `priceFromState`.
14. The script calls `pushToSheets(response)`.
15. If `GOOGLE_SERVICE_ACCOUNT_JSON` is not set, Sheets push is skipped with a clear log message.
16. If Sheets env vars are set, the script authenticates with the Service Account JSON and appends one row to the configured sheet.
17. Any Sheets failure is logged clearly and does not block the scrape result from printing.
18. The script writes formatted JSON to stdout.
19. If any required scrape page data is missing or invalid, the script writes a JSON error to stderr and exits with code `1`.

## Output Schema

`scrape_gold_future.js` currently returns the following JSON fields on success:

| Field | Type | Description |
| --- | --- | --- |
| `url` | string | Source Investing.com URL. Current value is `https://www.investing.com/commodities/gold`. |
| `contract` | string or null | Contract heading parsed from the page, for example `Gold (GCM6)`. Returns `null` if the heading regex does not match. |
| `visibleSeries` | string | Visible gold series label parsed from the returned HTML. Expected target value is `Real-time derived`. |
| `gcOptionFound` | boolean | Hardcoded `true` after the script successfully finds the `GC` selector option in embedded state. |
| `gcOptionLink` | string | Absolute Investing.com link built from the embedded `GC` option link. |
| `displayedPrice` | string or null | Visible price parsed from `data-test="instrument-price-last"`. Returns `null` if the price regex does not match. |
| `priceFromState` | string | Price formatted from embedded page state. Uses the visible instrument price by default, or the GC relative price when fallback logic is used. |
| `currency` | string | Currency from `instrument.price.currency`, expected to be `USD`. |
| `lastUpdateTimeUnixMs` | number | Numeric timestamp from `instrument.price.lastUpdateTime`. |
| `selectedSymbol` | string | Hardcoded selected symbol. Current value is `GC`. |
| `switchedToGc` | boolean | `false` when visible series is already `Real-time derived`; `true` when fallback GC embedded data is used. |
| `notes` | array of strings | Empty by default. Contains a fallback explanation when `visibleSeries` is not `Real-time derived`. |

Error output schema:

| Field | Type | Description |
| --- | --- | --- |
| `error` | string | Error message printed to stderr before the script exits with code `1`. |

## Current Status

Works now:

- Local standalone Node.js script exists.
- The script fetches Investing.com HTML through curl.
- The script parses `__NEXT_DATA__`.
- The script extracts the visible series label.
- The script extracts the visible contract heading when present.
- The script extracts the displayed price when present.
- The script confirms the embedded `GC` option exists.
- The script can append scrape rows to Google Sheets when the three Sheets environment variables are configured.
- The script skips Sheets push without failing when `GOOGLE_SERVICE_ACCOUNT_JSON` is not set.
- The script prints structured JSON on success.
- The script logs structured JSON errors and exits non-zero on failure.
- `package.json` exists with the `googleapis` dependency.
- GitHub Actions workflow exists for scheduled and manual runs.
- README setup documentation exists.

Not implemented yet:

- Automated tests.

Known limitation:

- Browser interaction is intentionally not part of this repo. Historical Playwright artifacts show Investing.com browser access was blocked by Cloudflare, so this repo should stay curl-based unless the project direction changes.

## Tech Stack

Current:

- Node.js.
- Built-in Node.js `child_process`.
- `curl.exe` on Windows and `curl` on Linux/macOS.
- `googleapis` for Google Sheets append.
- GitHub Actions on `ubuntu-latest`.
- Google Service Account credentials stored as GitHub Actions secrets.

## Environment Variables

- `GOOGLE_SERVICE_ACCOUNT_JSON`: Full Service Account JSON key as a single string. This is the entire contents of the downloaded `.json` key file.
- `GOOGLE_SHEET_ID`: Target Google Sheets spreadsheet ID from the sheet URL.
- `GOOGLE_SHEET_NAME`: Target worksheet tab name. Default is `ivt_raw`.

## GitHub Actions Plan

Workflow goals:

- Run on `ubuntu-latest`.
- Install/use Node.js.
- Run the scraper on a schedule.
- Allow manual runs with `workflow_dispatch`.
- Append the scrape result to Google Sheets after Sheets integration exists.
- Fail clearly when scraping or writing fails.

Suggested triggers:

- `workflow_dispatch` for manual testing.
- Scheduled cron, for example every 15 minutes during market hours or a simple fixed interval such as hourly.

Required GitHub Actions secrets after Sheets integration:

- `GOOGLE_SERVICE_ACCOUNT_JSON`.
- `GOOGLE_SHEET_ID`.
- `GOOGLE_SHEET_NAME`.

Implementation notes:

- Keep the workflow simple: checkout, setup Node.js, install dependencies only after `package.json` exists, run the scraper, append to Sheets.
- Do not add browser setup.
- Do not add Playwright.
- Ensure failed scrape or failed sheet append exits non-zero.
- Ensure logs include enough detail to diagnose missing page fields, missing secrets, authentication errors, and Google Sheets API errors.

## Future Direction

A CME scraper is planned as a separate repo, not part of this repository.

This repo should stay focused on:

- Investing.com gold futures page.
- GC / `Real-time derived` scrape result.
- Google Sheets output.
- GitHub Actions scheduled execution.

Do not merge future CME scraping code into this repo unless the project direction is explicitly changed.
