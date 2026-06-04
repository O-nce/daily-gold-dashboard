const numberFormatter = new Intl.NumberFormat('zh-CN', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2
});

const percentFormatter = new Intl.NumberFormat('zh-CN', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2
});

function sortRecords(records) {
  return [...(records || [])].sort((a, b) => a.date.localeCompare(b.date));
}

export function getLatestRecord(records) {
  return sortRecords(records).at(-1) || null;
}

export function getTrendRecords(records, days) {
  return sortRecords(records).slice(-days);
}

export function getRankedDomesticPrices(prices) {
  return [...(prices || [])]
    .filter((item) => item && typeof item.brand === 'string' && typeof item.sellPrice === 'number')
    .sort((a, b) => b.sellPrice - a.sellPrice)
    .slice(0, 10)
    .map((item, index) => ({
      ...item,
      rank: index + 1
    }));
}

export function renderGuidesState(guide) {
  return {
    sections: [...(guide.sections || [])].filter((section) => {
      return section && typeof section.title === 'string' && Array.isArray(section.items);
    })
  };
}

export function getYesterdayDelta(records) {
  const sorted = sortRecords(records);
  const latest = sorted.at(-1);
  const previous = sorted.at(-2);

  if (!latest || !previous) {
    return {
      value: 0,
      percent: 0,
      direction: 'flat'
    };
  }

  const value = Number((latest.cnyPerGram - previous.cnyPerGram).toFixed(2));
  const percent = previous.cnyPerGram === 0 ? 0 : Number(((value / previous.cnyPerGram) * 100).toFixed(2));

  return {
    value,
    percent,
    direction: value > 0 ? 'up' : value < 0 ? 'down' : 'flat'
  };
}

function formatSigned(value) {
  if (value > 0) return `+${numberFormatter.format(value)}`;
  return numberFormatter.format(value);
}

function formatDateTime(value) {
  if (!value) return '未知';
  return new Intl.DateTimeFormat('zh-CN', {
    dateStyle: 'medium',
    timeStyle: 'short',
    hour12: false
  }).format(new Date(value));
}

function getRecordStatus(record) {
  const sources = Object.values(record.sources || {});
  const isSample = sources.length === 0 || sources.some((source) => source === 'sample');

  if (isSample) {
    return {
      statusText: '样例数据',
      statusDetail: '当前页面读取的是本地样例数据。请运行 npm run update:prices 后再作为今日参考。'
    };
  }

  return {
    statusText: '已更新',
    statusDetail: '当前页面读取的是本地 data/prices.json 中的最新记录。'
  };
}

export function renderDashboardState(history) {
  const records = sortRecords(history.records);
  const latest = getLatestRecord(records);

  if (!latest) {
    return {
      hasData: false,
      message: '暂无金价数据。请先运行 npm run update:prices，或使用 data/prices.json 中的样例数据。'
    };
  }

  const delta = getYesterdayDelta(records);
  const sign = delta.value > 0 ? '+' : '';
  const status = getRecordStatus(latest);

  return {
    hasData: true,
    hero: {
      date: latest.date,
      cnyPerGram: numberFormatter.format(latest.cnyPerGram),
      deltaText: `${sign}${numberFormatter.format(delta.value)} (${sign}${percentFormatter.format(delta.percent)}%)`,
      deltaDirection: delta.direction,
      updatedAt: formatDateTime(latest.updatedAt),
      statusText: status.statusText,
      statusDetail: status.statusDetail
    },
    breakdown: {
      xauUsd: numberFormatter.format(latest.xauUsd),
      usdCny: Number(latest.usdCny).toFixed(4),
      sourceGold: latest.sources?.gold || 'unknown',
      sourceFx: latest.sources?.fx || 'unknown'
    },
    trend30: getTrendRecords(records, 30),
    trend90: getTrendRecords(records, 90),
    tableRows: [...records].reverse()
  };
}

function setText(id, value) {
  const element = document.getElementById(id);
  if (element) element.textContent = value;
}

function drawTrend(canvas, records) {
  if (!canvas || records.length === 0) return;

  const context = canvas.getContext('2d');
  const width = canvas.width;
  const height = canvas.height;
  const values = records.map((record) => record.cnyPerGram);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min || 1;
  const padding = 26;

  context.clearRect(0, 0, width, height);
  context.strokeStyle = '#d8dee7';
  context.lineWidth = 1;
  context.beginPath();
  context.moveTo(padding, height - padding);
  context.lineTo(width - padding, height - padding);
  context.stroke();

  context.strokeStyle = '#9b7b35';
  context.lineWidth = 3;
  context.beginPath();

  records.forEach((record, index) => {
    const x = records.length === 1
      ? width / 2
      : padding + (index / (records.length - 1)) * (width - padding * 2);
    const y = height - padding - ((record.cnyPerGram - min) / range) * (height - padding * 2);

    if (index === 0) context.moveTo(x, y);
    else context.lineTo(x, y);
  });

  context.stroke();

  context.fillStyle = '#5d6673';
  context.font = '13px system-ui';
  context.fillText(`¥${numberFormatter.format(max)}`, padding, 18);
  context.fillText(`¥${numberFormatter.format(min)}`, padding, height - 8);
}

function renderTable(rows) {
  const body = document.getElementById('history-body');
  if (!body) return;

  body.innerHTML = rows
    .map((record) => `
      <tr>
        <td>${record.date}</td>
        <td>¥${numberFormatter.format(record.cnyPerGram)}</td>
        <td>${numberFormatter.format(record.xauUsd)}</td>
        <td>${Number(record.usdCny).toFixed(4)}</td>
      </tr>
    `)
    .join('');
}

function renderDomesticPrices(prices) {
  const body = document.getElementById('domestic-prices-body');
  const updatedAt = document.getElementById('domestic-updated-at');
  const source = document.getElementById('domestic-source');
  if (!body) return;

  const ranked = getRankedDomesticPrices(prices.records);
  if (updatedAt) updatedAt.textContent = prices.updatedAt || '未知';
  if (source) source.textContent = prices.source || 'manual';

  if (ranked.length === 0) {
    body.innerHTML = '<tr><td colspan="5">暂无国内品牌金价数据。</td></tr>';
    return;
  }

  body.innerHTML = ranked
    .map((item) => `
      <tr>
        <td>${item.rank}</td>
        <td>${item.brand}</td>
        <td>¥${numberFormatter.format(item.sellPrice)}</td>
        <td>${typeof item.recyclePrice === 'number' ? `¥${numberFormatter.format(item.recyclePrice)}` : '--'}</td>
        <td>${item.note || '--'}</td>
      </tr>
    `)
    .join('');
}

function renderBuyingGuide(guide) {
  const container = document.getElementById('buying-guide-sections');
  if (!container) return;

  const state = renderGuidesState(guide);
  if (state.sections.length === 0) {
    container.innerHTML = '<p class="muted">暂无购买指南。</p>';
    return;
  }

  container.innerHTML = state.sections
    .map((section) => `
      <article class="guide-card">
        <h3>${section.title}</h3>
        <ul>
          ${section.items.map((item) => `<li>${item}</li>`).join('')}
        </ul>
      </article>
    `)
    .join('');
}

async function loadJson(path) {
  const response = await fetch(path, { cache: 'no-store' });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
}

function applyState(state) {
  const empty = document.getElementById('empty-state');
  const dashboard = document.getElementById('dashboard');

  if (!state.hasData) {
    empty.hidden = false;
    dashboard.hidden = true;
    setText('empty-message', state.message);
    return;
  }

  empty.hidden = true;
  dashboard.hidden = false;
  setText('price-date', state.hero.date);
  setText('cny-per-gram', `¥${state.hero.cnyPerGram}`);
  setText('daily-delta', state.hero.deltaText);
  setText('updated-at', state.hero.updatedAt);
  setText('data-status', state.hero.statusText);
  setText('status-detail', state.hero.statusDetail);
  setText('xau-usd', `$${state.breakdown.xauUsd}`);
  setText('usd-cny', state.breakdown.usdCny);
  setText('gold-source', state.breakdown.sourceGold);
  setText('fx-source', state.breakdown.sourceFx);

  const delta = document.getElementById('daily-delta');
  if (delta) delta.dataset.direction = state.hero.deltaDirection;

  drawTrend(document.getElementById('trend-30'), state.trend30);
  drawTrend(document.getElementById('trend-90'), state.trend90);
  renderTable(state.tableRows);
}

async function loadDashboard() {
  try {
    const history = await loadJson('./data/prices.json');
    applyState(renderDashboardState(history));
  } catch (error) {
    applyState({
      hasData: false,
      message: `读取 data/prices.json 失败：${error.message}`
    });
  }

  try {
    renderDomesticPrices(await loadJson('./data/domestic-prices.json'));
  } catch (error) {
    renderDomesticPrices({ records: [], source: `读取失败：${error.message}` });
  }

  try {
    renderBuyingGuide(await loadJson('./data/buying-guide.json'));
  } catch (error) {
    renderBuyingGuide({ sections: [{ title: '购买指南读取失败', items: [error.message] }] });
  }
}

if (typeof document !== 'undefined') {
  loadDashboard();
}
