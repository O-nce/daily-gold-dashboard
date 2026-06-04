#!/usr/bin/env node
import { fileURLToPath } from 'node:url';
import path from 'node:path';

import { fetchGoldPrice, fetchTlflowGoldSnapshot, fetchUsdCnyRate } from './lib/providers.js';
import {
  getLocalDateString,
  readPriceHistory,
  updatePriceHistory,
  writePriceHistory
} from './lib/prices.js';
import { updateDomesticPrices } from './update-domestic-prices.js';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dataPath = path.join(rootDir, 'data', 'prices.json');

async function main() {
  const history = await readPriceHistory(dataPath);
  const provider = process.env.PRICE_PROVIDER || 'tlflow';
  const useTlflow = provider === 'tlflow';
  const updated = await updatePriceHistory({
    existingHistory: history,
    date: process.env.PRICE_DATE || getLocalDateString(),
    goldProvider: () => (useTlflow ? fetchTlflowGoldSnapshot() : fetchGoldPrice()),
    fxProvider: useTlflow ? undefined : () => fetchUsdCnyRate()
  });

  await writePriceHistory(dataPath, updated);
  const latest = updated.records.at(-1);
  console.log(`Updated ${dataPath}`);
  console.log(`${latest.date}: XAU/USD ${latest.xauUsd}, USD/CNY ${latest.usdCny}, CNY/g ${latest.cnyPerGram}`);

  const domestic = await updateDomesticPrices();
  console.log(`Updated domestic prices: ${domestic.records.length} brands from ${domestic.source}`);
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
