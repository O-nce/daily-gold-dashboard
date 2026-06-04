# Daily Gold Dashboard

Daily Gold Dashboard 是本地/内网使用的个人金价看板。页面读取 `data/prices.json`，展示 XAU/USD、USD/CNY、换算后的人民币每克价格和历史趋势。

## 使用

```bash
npm test
npm run serve
```

打开 `http://127.0.0.1:4173` 查看看板。

## GitHub Pages 部署

仓库内置 `.github/workflows/pages.yml`。推送到 GitHub 后，在仓库设置里启用：

- Settings -> Pages
- Source 选择 `GitHub Actions`

之后每次推送 `main`，或每天 UTC 01:10，Actions 会自动更新数据、运行测试并部署静态页面。

## 每日更新

```bash
npm run update:prices
```

默认会读取 `https://gold.tlflow.cn/`，解析国内黄金 Au99.99、伦敦现货 XAU/USD 和 USD/CNY 参考汇率；同时读取 `https://precious.smm.cn/gold-price` 更新国内品牌金店挂牌价排行。品牌排行最多展示 10 条，但只展示来源页面中能解析到的黄金饰品挂牌价。两个来源都按每天一次的低频页面解析接入；如果页面结构变化，需要维护解析规则。

也可以切回拆分 API 模式：

- `GOLD_PRICE_URL`：金价 JSON 接口，默认 `https://api.gold-api.com/price/XAU`
- `FX_RATE_URL`：汇率 JSON 接口，默认 `https://api.frankfurter.dev/v1/latest?base=USD&symbols=CNY`

```bash
PRICE_PROVIDER=split-api npm run update:prices
```

只更新国内品牌金价：

```bash
npm run update:domestic
```

换算公式：

```text
人民币每克 = XAU/USD * USD/CNY / 31.1034768
```

仅作个人参考，不构成投资、交易或珠宝门店报价。

## macOS 每天自动更新

生成 LaunchAgent 配置：

```bash
npm run print:launchd > ~/Library/LaunchAgents/local.daily-gold-dashboard.update.plist
launchctl load ~/Library/LaunchAgents/local.daily-gold-dashboard.update.plist
```

默认每天 09:05 更新。可以通过环境变量调整：

```bash
UPDATE_HOUR=8 UPDATE_MINUTE=30 npm run print:launchd
```
