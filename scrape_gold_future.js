const { execFileSync } = require('child_process');
const { google } = require('googleapis');

const URL = 'https://www.investing.com/commodities/gold';
const curlCmd = process.platform === 'win32' ? 'curl.exe' : 'curl';
const CURL_ARGS = [
  '-sL',
  URL,
  '-H',
  'User-Agent: Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/135.0.0.0 Safari/537.36',
  '-H',
  'Accept-Language: en-US,en;q=0.9',
];

function fetchHtml() {
  return execFileSync(curlCmd, CURL_ARGS, {
    encoding: 'utf8',
    maxBuffer: 20 * 1024 * 1024,
  });
}

function parseNextData(html) {
  const match = html.match(
    /<script id="__NEXT_DATA__" type="application\/json">([\s\S]*?)<\/script>/
  );

  if (!match) {
    throw new Error('Could not find __NEXT_DATA__ on the page.');
  }

  return JSON.parse(match[1]);
}

function parseVisibleSeries(html) {
  const match = html.match(
    /data-test="flag-gold"[\s\S]*?text-ellipsis text-xs\/5 font-normal">([^<]+)<\/span>/
  );

  if (!match) {
    throw new Error('Could not find the visible gold series label.');
  }

  return match[1].trim();
}

function parseDisplayedContract(html) {
  const match = html.match(/<h1[^>]*>\s*(Gold \([^)]+\))\s*<\/h1>/);
  return match ? match[1].trim() : null;
}

function parseDisplayedPrice(html) {
  const match = html.match(
    /data-test="instrument-price-last">([^<]+)<\/div>/
  );
  return match ? match[1].trim() : null;
}

function formatPrice(value, decimals = 2) {
  return Number(value).toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

async function pushToSheets(data) {
  if (!process.env.GOOGLE_SERVICE_ACCOUNT_JSON) {
    console.log('[Sheets] Skipped — GOOGLE_SERVICE_ACCOUNT_JSON not set');
    return;
  }

  try {
    const credentials = JSON.parse(process.env.GOOGLE_SERVICE_ACCOUNT_JSON);
    const auth = new google.auth.GoogleAuth({
      credentials,
      scopes: ['https://www.googleapis.com/auth/spreadsheets'],
    });
    const sheetId = process.env.GOOGLE_SHEET_ID;
    const sheetName = process.env.GOOGLE_SHEET_NAME || 'ivt_raw';

    if (!sheetId) {
      throw new Error('GOOGLE_SHEET_ID not set');
    }

    const now = new Date();
    const nowIso = now.toISOString();
    const notes = Array.isArray(data.notes) ? data.notes.join(' | ') : '';
    const row = [
      nowIso.slice(0, 10),
      nowIso.slice(11, 19),
      now.toLocaleDateString('th-TH', { timeZone: 'Asia/Bangkok' }),
      now.toLocaleTimeString('th-TH', {
        timeZone: 'Asia/Bangkok',
        hour12: false,
      }),
      data.contract,
      data.visibleSeries,
      data.priceFromState,
      data.currency,
      data.lastUpdateTimeUnixMs,
      data.switchedToGc,
      notes,
    ];
    const sheets = google.sheets({ version: 'v4', auth });

    await sheets.spreadsheets.values.append({
      spreadsheetId: sheetId,
      range: `${sheetName}!A:K`,
      valueInputOption: 'USER_ENTERED',
      insertDataOption: 'INSERT_ROWS',
      requestBody: {
        values: [row],
      },
    });

    console.log('[Sheets] Row appended successfully');
  } catch (error) {
    console.error(`[Sheets] Failed to append row: ${error.message}`);
  }
}

async function main() {
  const html = fetchHtml();
  const nextData = parseNextData(html);
  const commodityStore = nextData?.props?.pageProps?.state?.commodityStore;
  const instrument = commodityStore?.instrument;
  const price = instrument?.price;
  const relatives = instrument?.relatives?.relatives || [];

  if (!price) {
    throw new Error('Could not find commodity price data in __NEXT_DATA__.');
  }

  const visibleSeries = parseVisibleSeries(html);
  const displayedContract = parseDisplayedContract(html);
  const displayedPrice = parseDisplayedPrice(html);
  const gcRelative = relatives.find((item) => item.symbol === 'GC');

  if (!gcRelative) {
    throw new Error('Could not find the GC option in the series selector data.');
  }

  const response = {
    url: URL,
    contract: displayedContract,
    visibleSeries,
    gcOptionFound: true,
    gcOptionLink: `https://www.investing.com${gcRelative.link}`,
    displayedPrice,
    priceFromState: formatPrice(price.last, price.lastDecimalPrecision ?? 2),
    currency: price.currency,
    lastUpdateTimeUnixMs: Number(price.lastUpdateTime),
    selectedSymbol: 'GC',
    switchedToGc: false,
    notes: [],
  };

  if (visibleSeries !== 'Real-time derived') {
    response.switchedToGc = true;
    response.notes.push(
      'Visible series was not Real-time derived. Used the embedded GC selector entry from page state as the fallback source.'
    );
    response.priceFromState = formatPrice(
      gcRelative.last,
      gcRelative.lastDecimalPrecision ?? 2
    );
  }

  await pushToSheets(response);
  console.log(JSON.stringify(response, null, 2));
}

main().catch((error) => {
  console.error(
    JSON.stringify(
      {
        error: error.message,
      },
      null,
      2
    )
  );
  process.exit(1);
});
