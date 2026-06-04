import { promises as fs } from 'node:fs';
import path from 'node:path';

const TROY_OUNCE_GRAMS = 31.1034768;

function assertPositiveNumber(value, name) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
    throw new Error(`${name} must be a positive number`);
  }
}

function roundTo(value, digits) {
  return Number(value.toFixed(digits));
}

export function calculateCnyPerGram(xauUsd, usdCny) {
  assertPositiveNumber(xauUsd, 'xauUsd');
  assertPositiveNumber(usdCny, 'usdCny');

  return roundTo((xauUsd * usdCny) / TROY_OUNCE_GRAMS, 2);
}

export function normalizePriceHistory(history) {
  if (!history || !Array.isArray(history.records)) {
    return { records: [] };
  }

  return {
    records: history.records
      .filter((record) => record && typeof record.date === 'string')
      .sort((a, b) => a.date.localeCompare(b.date))
  };
}

export function mergeDailyRecord(history, record) {
  const records = [...normalizePriceHistory({ records: history }).records];
  const index = records.findIndex((item) => item.date === record.date);

  if (index >= 0) {
    records[index] = record;
  } else {
    records.push(record);
  }

  return records.sort((a, b) => a.date.localeCompare(b.date));
}

export async function readPriceHistory(filePath) {
  try {
    const content = await fs.readFile(filePath, 'utf8');
    return normalizePriceHistory(JSON.parse(content));
  } catch (error) {
    if (error.code === 'ENOENT') {
      return { records: [] };
    }
    throw error;
  }
}

export async function writePriceHistory(filePath, history) {
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  await fs.writeFile(filePath, `${JSON.stringify(normalizePriceHistory(history), null, 2)}\n`);
}

export async function updatePriceHistory({
  existingHistory,
  date,
  goldProvider,
  fxProvider,
  nowIso = new Date().toISOString()
}) {
  const history = normalizePriceHistory(existingHistory);
  const [gold, fx] = fxProvider
    ? await Promise.all([goldProvider(), fxProvider()])
    : [await goldProvider(), null];

  assertPositiveNumber(gold.xauUsd, 'xauUsd');
  const usdCny = fx?.usdCny ?? gold.usdCny;
  assertPositiveNumber(usdCny, 'usdCny');

  const record = {
    date,
    xauUsd: roundTo(gold.xauUsd, 2),
    usdCny: roundTo(usdCny, 4),
    cnyPerGram: roundTo(gold.cnyPerGram ?? calculateCnyPerGram(gold.xauUsd, usdCny), 2),
    updatedAt: nowIso,
    sources: {
      gold: gold.source || 'unknown',
      fx: fx?.source || gold.source || 'unknown'
    },
    status: 'ok'
  };

  return {
    records: mergeDailyRecord(history.records, record)
  };
}

export function getLocalDateString(date = new Date()) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(date);
}
