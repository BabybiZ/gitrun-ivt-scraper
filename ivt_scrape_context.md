# IVT Scrape Context

## Goal

Scrape the Gold Futures price from:

- `https://www.investing.com/commodities/gold`

Required logic from the original task:

1. Check the series shown under `Gold (...)`.
2. The series must be `Real-time derived`.
3. If it is not `Real-time derived`, open the selector dropdown and choose `GC`.
4. Scrape the displayed price from the element with `data-test="instrument-price-last"`.

## What Was Done

### 1. Checked the workspace

- Confirmed the workspace was essentially empty at the start.
- Determined there was no existing scraper to modify.

### 2. Used the Playwright skill and verified tooling

- Read the local Playwright skill instructions from:
  - `C:\Users\ADMIN\.codex\skills\playwright\SKILL.md`
- Verified `npx` was available.
- Installed Playwright Chromium for browser automation.

### 3. Tried browser automation first

- Opened the Investing.com gold page with Playwright CLI.
- Attempted to snapshot the page and identify the series selector and price element.

### 4. Investigated the browser failure

- Playwright did not reach the actual Gold page content.
- Investing.com returned a Cloudflare security verification page (`Just a moment...`) instead of the real instrument page.
- Because of that, the requested click flow could not be executed reliably in the browser environment here.

### 5. Switched to a direct page-fetch approach

- Fetched the live page HTML using `curl.exe` with browser-like headers.
- Confirmed the real page content was available from direct HTTP fetch even though Playwright was blocked.
- Located the live HTML markers for:
  - the visible series label
  - the `GC` option
  - the displayed price
  - the contract heading `Gold (GCM6)` at the time of testing

### 6. Inspected embedded page state

- Parsed the page's embedded `__NEXT_DATA__` JSON.
- Found stable data in:
  - `props.pageProps.state.commodityStore.instrument`
- Confirmed the embedded state included:
  - the current price
  - the visible instrument data
  - the list of related instruments / selector options
  - the `GC` instrument entry

### 7. Created the scraper

Created:

- [scrape_gold_future.js](C:\Users\ADMIN\Desktop\IVT_SCRAPE\scrape_gold_future.js)

The script:

- fetches the Gold page HTML with `curl.exe`
- parses `__NEXT_DATA__`
- extracts the visible series label from the HTML
- extracts the displayed contract text like `Gold (GCM6)`
- extracts the displayed price from `data-test="instrument-price-last"`
- confirms the `GC` option exists in the related instrument data
- returns JSON output with the scraped result

### 8. Verified the script

Ran:

```powershell
node C:\Users\ADMIN\Desktop\IVT_SCRAPE\scrape_gold_future.js
```

Observed result at verification time:

```json
{
  "url": "https://www.investing.com/commodities/gold",
  "contract": "Gold (GCM6)",
  "visibleSeries": "Real-time derived",
  "gcOptionFound": true,
  "gcOptionLink": "https://www.investing.com/commodities/gold",
  "displayedPrice": "4,879.60",
  "priceFromState": "4,879.60",
  "currency": "USD",
  "lastUpdateTimeUnixMs": 1776461988000,
  "selectedSymbol": "GC",
  "switchedToGc": false,
  "notes": []
}
```

## What Works

- The workspace now contains a working local scraper script:
  - [scrape_gold_future.js](C:\Users\ADMIN\Desktop\IVT_SCRAPE\scrape_gold_future.js)
- The script can fetch the live Investing.com Gold page in this environment.
- The script can read the visible series label from the returned HTML.
- The script can verify whether the visible series is `Real-time derived`.
- The script can confirm that a `GC` option exists in the instrument selector data.
- The script can extract the displayed price from the page HTML.
- The script can also extract price data from the embedded page state as a second source.
- The script was successfully run and returned a valid result.

## What Does Not Work

- Real browser automation of the page does not work reliably in this environment.
- The exact requested UI interaction is not being performed:
  - it does not click the dropdown SVG
  - it does not click the `GC` anchor in a live browser
- The reason is that Playwright was blocked by Cloudflare security verification and did not get the real page content.

## Important Limitation

The current implementation does **not** truly switch the page in a browser when the visible series is not `Real-time derived`.

What it does instead:

- detects that the visible series is not `Real-time derived`
- finds the `GC` entry in embedded page data
- uses that `GC` entry as a fallback source for the price

So:

- the validation logic is implemented
- the fallback data logic is implemented
- the literal browser click flow is **not** implemented successfully in this environment

## Current Files

- [scrape_gold_future.js](C:\Users\ADMIN\Desktop\IVT_SCRAPE\scrape_gold_future.js)
- [ivt_scrape_context.md](C:\Users\ADMIN\Desktop\IVT_SCRAPE\ivt_scrape_context.md)

## How To Use

Use this only as a local manual scraper.

### Prerequisites

1. Make sure Node.js is installed.
2. Make sure `curl.exe` is available in Windows.
3. Open PowerShell.
4. Go to the project folder:

```powershell
cd C:\Users\ADMIN\Desktop\IVT_SCRAPE
```

### Run The Scraper

Run:

```powershell
node .\scrape_gold_future.js
```

The script prints JSON to the terminal.

### Read The Output

Important fields:

- `contract`: the visible contract title, for example `Gold (GCM6)`
- `visibleSeries`: the series currently shown on the page
- `displayedPrice`: the visible price from the page HTML
- `priceFromState`: the price parsed from embedded page state
- `selectedSymbol`: expected to be `GC`
- `switchedToGc`: `false` means the page was already acceptable; `true` means fallback GC data was used
- `notes`: explains fallback behavior when needed

### Decide If The Result Is Acceptable

1. Check `visibleSeries`.
2. If it is `Real-time derived`, use `displayedPrice`.
3. If it is not `Real-time derived`, review `switchedToGc` and `notes`.
4. In that fallback case, treat `priceFromState` as the usable value from the embedded `GC` data.

### Known Limits Before Use

1. This is not a browser-driven scraper.
2. It does not actually click the Investing.com dropdown UI.
3. It depends on the current HTML structure and `__NEXT_DATA__` structure staying available.
4. If Investing.com changes the page structure or blocks the request path, the script may stop working.

## Recommended Interpretation

If the requirement is:

- "get the Gold Futures price while ensuring the selected series is effectively GC / Real-time derived"

then the current script is usable.

If the requirement is strictly:

- "perform the actual visible browser clicks on the page UI"

then that part is still blocked by Investing.com's Cloudflare challenge in Playwright and remains unresolved.
