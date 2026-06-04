import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  getLatestRecord,
  getRankedDomesticPrices,
  getTrendRecords,
  getYesterdayDelta,
  renderDashboardState,
  renderGuidesState
} from '../public/app.js';

describe('dashboard state helpers', () => {
  const records = [
    { date: '2026-06-01', xauUsd: 2350, usdCny: 7.16, cnyPerGram: 540.8, updatedAt: '2026-06-01T08:00:00.000Z' },
    { date: '2026-06-02', xauUsd: 2360, usdCny: 7.17, cnyPerGram: 543.91, updatedAt: '2026-06-02T08:00:00.000Z' },
    { date: '2026-06-03', xauUsd: 2380, usdCny: 7.18, cnyPerGram: 549.34, updatedAt: '2026-06-03T08:00:00.000Z' }
  ];

  it('selects the newest record by date', () => {
    assert.equal(getLatestRecord([records[2], records[0], records[1]]).date, '2026-06-03');
  });

  it('calculates the latest day-over-day delta', () => {
    assert.deepEqual(getYesterdayDelta(records), {
      value: 5.43,
      percent: 1.0,
      direction: 'up'
    });
  });

  it('limits trend records to the requested number of days', () => {
    assert.deepEqual(getTrendRecords(records, 2).map((record) => record.date), ['2026-06-02', '2026-06-03']);
  });

  it('renders an empty state when no records exist', () => {
    const state = renderDashboardState({ records: [] });

    assert.equal(state.hasData, false);
    assert.match(state.message, /暂无金价数据/);
  });

  it('renders the hero state and table rows from records', () => {
    const state = renderDashboardState({ records });

    assert.equal(state.hasData, true);
    assert.equal(state.hero.cnyPerGram, '549.34');
    assert.equal(state.hero.deltaText, '+5.43 (+1.00%)');
    assert.equal(state.tableRows.length, 3);
  });

  it('marks sample data as not live', () => {
    const state = renderDashboardState({
      records: [
        {
          date: '2026-06-04',
          xauUsd: 2400,
          usdCny: 7.2,
          cnyPerGram: 555.56,
          updatedAt: '2026-06-04T08:00:00.000Z',
          sources: { gold: 'sample', fx: 'sample' },
          status: 'ok'
        }
      ]
    });

    assert.equal(state.hero.statusText, '样例数据');
    assert.match(state.hero.statusDetail, /运行 npm run update:prices/);
  });

  it('ranks domestic brand prices by sell price', () => {
    const ranked = getRankedDomesticPrices([
      { brand: 'B', sellPrice: 738, recyclePrice: 690 },
      { brand: 'A', sellPrice: 746, recyclePrice: 692 },
      { brand: 'C', sellPrice: 730, recyclePrice: 688 }
    ]);

    assert.deepEqual(ranked.map((item) => item.rank), [1, 2, 3]);
    assert.deepEqual(ranked.map((item) => item.brand), ['A', 'B', 'C']);
  });

  it('renders jewelry buying guide categories', () => {
    const state = renderGuidesState({
      sections: [
        { title: '进店必问', items: ['今日金价是多少', '工费怎么算'] },
        { title: '避坑提醒', items: ['一口价先换算克价'] }
      ]
    });

    assert.equal(state.sections.length, 2);
    assert.match(state.sections[0].items[0], /今日金价/);
  });
});
