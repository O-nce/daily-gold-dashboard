const DEFAULT_GOLD_URL = 'https://api.gold-api.com/price/XAU';
const DEFAULT_FX_URL = 'https://api.frankfurter.dev/v1/latest?base=USD&symbols=CNY';
const TLFLOW_GOLD_URL = 'https://gold.tlflow.cn/';
const SMM_DOMESTIC_URL = 'https://precious.smm.cn/gold-price';
const DOMESTIC_BRANDS = [
  '周大福',
  '周生生',
  '老凤祥',
  '六福珠宝',
  '谢瑞麟',
  '菜百首饰',
  '中国黄金',
  '潮宏基',
  '老庙黄金',
  '明牌珠宝'
];

async function fetchJson(url) {
  const response = await fetch(url, {
    headers: {
      accept: 'application/json'
    }
  });

  if (!response.ok) {
    throw new Error(`Request failed for ${url}: ${response.status} ${response.statusText}`);
  }

  return response.json();
}

export async function fetchGoldPrice({ url = process.env.GOLD_PRICE_URL || DEFAULT_GOLD_URL } = {}) {
  const data = await fetchJson(url);
  const price = data.price ?? data.xauUsd ?? data.rates?.XAU;

  if (typeof price !== 'number') {
    throw new Error('Gold provider response did not include a numeric price');
  }

  return {
    xauUsd: price,
    source: url
  };
}

export async function fetchUsdCnyRate({ url = process.env.FX_RATE_URL || DEFAULT_FX_URL } = {}) {
  const data = await fetchJson(url);
  const rate = data.rates?.CNY ?? data.usdCny;

  if (typeof rate !== 'number') {
    throw new Error('FX provider response did not include a numeric USD/CNY rate');
  }

  return {
    usdCny: rate,
    source: url
  };
}

function extractNumberAfter(text, label, unit) {
  const pattern = new RegExp(`${label}[\\s\\S]*?([0-9]+(?:\\.[0-9]+)?)\\s*${unit}`);
  const match = text.match(pattern);
  return match ? Number(match[1]) : null;
}

function extractUpdatedAtAfter(text, label) {
  const pattern = new RegExp(`${label}[\\s\\S]*?更新于\\s*([0-9]{4}-[0-9]{2}-[0-9]{2}\\s+[0-9]{2}:[0-9]{2}:[0-9]{2})`);
  return text.match(pattern)?.[1] || null;
}

export function parseTlflowGoldPage(html) {
  const text = html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const domesticCnyPerGram = extractNumberAfter(text, '国内黄金', '元/克');
  const xauUsd = extractNumberAfter(text, '伦敦现货', '美元/盎司');
  const usdCny = Number(text.match(/参考汇率\s*([0-9]+(?:\.[0-9]+)?)\s*USD\/CNY/)?.[1]);
  const domesticUpdatedAt = extractUpdatedAtAfter(text, '国内黄金');
  const londonUpdatedAt = extractUpdatedAtAfter(text, '伦敦现货');

  if (!domesticCnyPerGram || !xauUsd || !Number.isFinite(usdCny)) {
    throw new Error('Could not parse gold.tlflow.cn gold price values');
  }

  return {
    domesticCnyPerGram,
    xauUsd,
    usdCny,
    domesticUpdatedAt,
    londonUpdatedAt
  };
}

export async function fetchTlflowGoldSnapshot({ url = process.env.TLFLOW_GOLD_URL || TLFLOW_GOLD_URL } = {}) {
  const response = await fetch(url, {
    headers: {
      accept: 'text/html'
    }
  });

  if (!response.ok) {
    throw new Error(`Request failed for ${url}: ${response.status} ${response.statusText}`);
  }

  const snapshot = parseTlflowGoldPage(await response.text());

  return {
    xauUsd: snapshot.xauUsd,
    usdCny: snapshot.usdCny,
    cnyPerGram: snapshot.domesticCnyPerGram,
    source: url,
    updatedAt: snapshot.domesticUpdatedAt || snapshot.londonUpdatedAt
  };
}

function normalizeHtmlText(html) {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function isGoldJewelryProduct(product) {
  if (/回收|基础|投资|金条|铂|PT|白银|银|钯|K金/i.test(product)) return false;
  return /黄金|足金|首饰/.test(product);
}

export function parseSmmDomesticPricesPage(html) {
  const text = normalizeHtmlText(html);
  const recordsByBrand = new Map();

  for (const brand of DOMESTIC_BRANDS) {
    const nextBrands = DOMESTIC_BRANDS.filter((item) => item !== brand).join('|');
    const pattern = new RegExp(`${brand}\\s+([^\\d]+?)\\s+([0-9]+(?:\\.[0-9]+)?)\\s+([0-9]{4}-[0-9]{2}-[0-9]{2})`, 'g');
    const recyclePattern = new RegExp(`${brand}\\s+[^\\d]*回收[^\\d]*\\s+([0-9]+(?:\\.[0-9]+)?)\\s+([0-9]{4}-[0-9]{2}-[0-9]{2})`);
    const recycleMatch = text.match(recyclePattern);
    const recyclePrice = recycleMatch ? Number(recycleMatch[1]) : undefined;
    let match;

    while ((match = pattern.exec(text)) !== null) {
      const product = match[1].replace(new RegExp(`\\s*(?:${nextBrands})\\s*$`), '').trim();
      const sellPrice = Number(match[2]);
      const updatedAt = match[3];

      if (!isGoldJewelryProduct(product)) continue;

      const current = recordsByBrand.get(brand);
      if (!current || sellPrice > current.sellPrice) {
        recordsByBrand.set(brand, {
          brand,
          product,
          sellPrice,
          recyclePrice,
          updatedAt,
          note: '金店挂牌价，工费另计'
        });
      }
    }
  }

  const records = [...recordsByBrand.values()]
    .sort((a, b) => b.sellPrice - a.sellPrice)
    .slice(0, 10);

  if (records.length === 0) {
    throw new Error('Could not parse SMM domestic brand gold prices');
  }

  return {
    updatedAt: records[0].updatedAt,
    source: SMM_DOMESTIC_URL,
    records
  };
}

export async function fetchSmmDomesticPrices({ url = process.env.DOMESTIC_PRICES_URL || SMM_DOMESTIC_URL } = {}) {
  const response = await fetch(url, {
    headers: {
      accept: 'text/html'
    }
  });

  if (!response.ok) {
    throw new Error(`Request failed for ${url}: ${response.status} ${response.statusText}`);
  }

  const prices = parseSmmDomesticPricesPage(await response.text());
  return {
    ...prices,
    source: url
  };
}
