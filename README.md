# gitrun-ivt-scraper

This repo runs a standalone Node.js scraper for the GC gold futures price from Investing.com, prints the scrape result as JSON, and can append each successful scrape to Google Sheets from GitHub Actions using a Google Service Account JSON key.

## Setup

1. Create a Google Sheet and add a worksheet tab named `ivt_raw`, or choose another tab name and use it as `GOOGLE_SHEET_NAME`.
2. Create a Google Cloud Service Account with Google Sheets API access.
3. Download the Service Account JSON key.
4. Share the target Google Sheet with the Service Account `client_email`.
5. Add these GitHub repository secrets:
   - `GOOGLE_SERVICE_ACCOUNT_JSON`: Full contents of the downloaded Service Account `.json` key file as one string.
   - `GOOGLE_SHEET_ID`: Spreadsheet ID from the Google Sheet URL.
   - `GOOGLE_SHEET_NAME`: Worksheet tab name. Use `ivt_raw` unless you intentionally choose another tab.

## Output Columns

| Column | Description |
| --- | --- |
| `timestamp_utc` | Scrape time in UTC from `new Date().toISOString()`. |
| `timestamp_bkk` | Scrape time formatted for `Asia/Bangkok`. |
| `contract` | Visible contract heading parsed from Investing.com, for example `Gold (GCM6)`. |
| `visibleSeries` | Visible series label parsed from the page. Expected target is `Real-time derived`. |
| `displayedPrice` | Visible price parsed from `data-test="instrument-price-last"`. |
| `priceFromState` | Price formatted from embedded page state, or GC fallback state when needed. |
| `currency` | Currency from embedded price state, expected to be `USD`. |
| `lastUpdateTimeUnixMs` | Numeric Investing.com last update timestamp from embedded page state. |
| `switchedToGc` | `true` when fallback GC embedded data was used because the visible series was not `Real-time derived`. |
| `notes` | Joined notes from the scrape result, separated by ` | `. |

## Local Testing

Install dependencies:

```powershell
npm install
```

Run without Google Sheets credentials:

```powershell
npm run scrape
```

The scraper will print `[Sheets] Skipped — GOOGLE_SERVICE_ACCOUNT_JSON not set` and still print the JSON scrape result.

Run with Google Sheets credentials by setting the three environment variables from `.env.example`, then run:

```powershell
node scrape_gold_future.js
```

Credentials must come from environment variables only. Do not hardcode Service Account JSON, Sheet IDs, or worksheet names in source code.

## GitHub Actions Schedule

The workflow uses:

```yaml
cron: '0,30 2-8 * * 1-5'
```

GitHub Actions cron uses UTC. This schedule runs every 30 minutes from 02:00 through 08:30 UTC, Monday through Friday. In Bangkok time, that is 09:00 through 15:30 ICT, Monday through Friday.

Manual runs are also available through `workflow_dispatch`.

## Curl Runtime

The script chooses the curl command by platform:

- Windows: `curl.exe`
- Linux/macOS, including GitHub Actions `ubuntu-latest`: `curl`

No browser, Puppeteer, or Playwright runtime is required.
