import assert from 'node:assert/strict';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';

import {
  calculateCnyPerGram,
  mergeDailyRecord,
  normalizePriceHistory,
  readPriceHistory,
  updatePriceHistory,
  writePriceHistory
} from '../scripts/lib/prices.js';
import { parseSmmDomesticPricesPage, parseTlflowGoldPage } from '../scripts/lib/providers.js';

describe('calculateCnyPerGram', () => {
  it('converts XAU/USD and USD/CNY to CNY per gram', () => {
    assert.equal(calculateCnyPerGram(2400, 7.2), 555.56);
  });

  it('rejects invalid market inputs', () => {
    assert.throws(() => calculateCnyPerGram(0, 7.2), /positive number/);
    assert.throws(() => calculateCnyPerGram(2400, Number.NaN), /positive number/);
  });
});

describe('mergeDailyRecord', () => {
  it('adds a new daily record in chronological order', () => {
    const history = [
      { date: '2026-06-03', xauUsd: 2380, usdCny: 7.18, cnyPerGram: 549.34 }
    ];
    const merged = mergeDailyRecord(history, {
      date: '2026-06-04',
      xauUsd: 2400,
      usdCny: 7.2,
      cnyPerGram: 555.56
    });

    assert.deepEqual(merged.map((record) => record.date), ['2026-06-03', '2026-06-04']);
  });

  it('replaces an existing date instead of duplicating it', () => {
    const merged = mergeDailyRecord(
      [
        { date: '2026-06-04', xauUsd: 2300, usdCny: 7.1, cnyPerGram: 525.0 }
      ],
      { date: '2026-06-04', xauUsd: 2400, usdCny: 7.2, cnyPerGram: 555.89 }
    );

    assert.equal(merged.length, 1);
    assert.equal(merged[0].xauUsd, 2400);
  });
});

describe('normalizePriceHistory', () => {
  it('returns an empty data set when no file exists yet', () => {
    assert.deepEqual(normalizePriceHistory(undefined), { records: [] });
  });

  it('keeps only valid record arrays', () => {
    assert.deepEqual(normalizePriceHistory({ records: 'bad' }), { records: [] });
  });
});

describe('updatePriceHistory', () => {
  it('appends a calculated daily record from provider values', async () => {
    const result = await updatePriceHistory({
      existingHistory: { records: [] },
      date: '2026-06-04',
      goldProvider: async () => ({ xauUsd: 2400, source: 'test-gold' }),
      fxProvider: async () => ({ usdCny: 7.2, source: 'test-fx' }),
      nowIso: '2026-06-04T08:00:00.000Z'
    });

    assert.deepEqual(result.records[0], {
      date: '2026-06-04',
      xauUsd: 2400,
      usdCny: 7.2,
      cnyPerGram: 555.56,
      updatedAt: '2026-06-04T08:00:00.000Z',
      sources: {
        gold: 'test-gold',
        fx: 'test-fx'
      },
      status: 'ok'
    });
  });

  it('returns the old history untouched when a provider fails', async () => {
    const existingHistory = {
      records: [
        {
          date: '2026-06-03',
          xauUsd: 2380,
          usdCny: 7.18,
          cnyPerGram: 549.34,
          status: 'ok'
        }
      ]
    };

    await assert.rejects(
      updatePriceHistory({
        existingHistory,
        date: '2026-06-04',
        goldProvider: async () => {
          throw new Error('upstream unavailable');
        },
        fxProvider: async () => ({ usdCny: 7.2, source: 'test-fx' }),
        nowIso: '2026-06-04T08:00:00.000Z'
      }),
      /upstream unavailable/
    );

    assert.deepEqual(existingHistory.records[0].date, '2026-06-03');
  });
});

describe('price history files', () => {
  it('writes and reads history under paths with spaces and non-ASCII characters', async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), '每日 金价-'));
    const filePath = path.join(dir, 'data', 'prices.json');

    await writePriceHistory(filePath, {
      records: [{ date: '2026-06-04', xauUsd: 2400, usdCny: 7.2, cnyPerGram: 555.56 }]
    });

    const history = await readPriceHistory(filePath);

    assert.equal(history.records[0].date, '2026-06-04');
  });
});

describe('parseTlflowGoldPage', () => {
  it('extracts domestic, London spot, and USD/CNY values from gold.tlflow.cn HTML', () => {
    const parsed = parseTlflowGoldPage(`
      国内黄金 上海金交所 · Au99.99
      人民币
      974.90 元/克
      更新于 2026-06-04 15:07:38
      伦敦现货 London OTC · XAU/USD
      国际现货
      4468.72 美元/盎司
      更新于 2026-06-04 15:07:00
      参考汇率 7.2000 USD/CNY
    `);

    assert.deepEqual(parsed, {
      domesticCnyPerGram: 974.9,
      xauUsd: 4468.72,
      usdCny: 7.2,
      domesticUpdatedAt: '2026-06-04 15:07:38',
      londonUpdatedAt: '2026-06-04 15:07:00'
    });
  });
});

describe('parseSmmDomesticPricesPage', () => {
  it('extracts one ranked gold quote per domestic brand', () => {
    const parsed = parseSmmDomesticPricesPage(`
      品牌 产品 价格 更新时间
      中国黄金 999黄金 1323 2026-06-03
      中国黄金 PT950铂金 690 2026-06-03
      六福珠宝 黄金 1357 2026-06-03
      周大福 首饰黄金 1360 2026-06-03
      周大福 黄金回收 943 2026-06-03
      周生生 黄金 1362 2026-06-03
      老凤祥 黄金 1356 2026-06-03
      菜百首饰 投资基础金价 976.0 2026-06-03
      菜百首饰 足金999 1350 2026-06-03
    `);

    assert.deepEqual(parsed.records.slice(0, 3).map((record) => record.brand), ['周生生', '周大福', '六福珠宝']);
    assert.deepEqual(parsed.records.find((record) => record.brand === '周大福'), {
      brand: '周大福',
      product: '首饰黄金',
      sellPrice: 1360,
      recyclePrice: 943,
      updatedAt: '2026-06-03',
      note: '金店挂牌价，工费另计'
    });
  });
});
