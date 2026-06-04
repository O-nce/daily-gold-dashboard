#!/usr/bin/env node
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { fetchSmmDomesticPrices } from './lib/providers.js';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dataPath = path.join(rootDir, 'data', 'domestic-prices.json');

export async function updateDomesticPrices(filePath = dataPath) {
  const prices = await fetchSmmDomesticPrices();
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  await fs.writeFile(filePath, `${JSON.stringify(prices, null, 2)}\n`);
  return prices;
}

async function main() {
  const prices = await updateDomesticPrices();
  console.log(`Updated ${dataPath}`);
  console.log(`${prices.updatedAt}: ${prices.records.length} domestic brand prices from ${prices.source}`);
}

if (process.argv[1] && import.meta.url === new URL(process.argv[1], 'file:').href) {
  main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
