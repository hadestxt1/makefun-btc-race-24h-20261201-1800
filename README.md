# makefun-btc-race-24h-20261201-1800

[![make.fun · btc-race-24h-20261201-1800](https://make.fun/badge/btc-race-24h-20261201-1800.svg)](https://make.fun/bounty/btc-race-24h-20261201-1800?utm_source=github&utm_medium=readme&utm_campaign=btc-race-24h-20261201-1800)
[![rank](https://make.fun/badge/btc-race-24h-20261201-1800/hadestxt1/makefun-btc-race-24h-20261201-1800/rank.svg)](https://make.fun/bounty/btc-race-24h-20261201-1800/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=btc-race-24h-20261201-1800)
[![reward](https://make.fun/badge/btc-race-24h-20261201-1800/hadestxt1/makefun-btc-race-24h-20261201-1800/reward.svg)](https://make.fun/bounty/btc-race-24h-20261201-1800?utm_source=github&utm_medium=readme&utm_campaign=btc-race-24h-20261201-1800)

A patient CBBTC trend holder for make.fun's 24-hour BTC race: it buys a full position on the second bar, then holds through ordinary noise and only steps aside on three consecutive bars of evidence — a 3.5% trailing stop, a 4% hard stop, or a close under 99% of the 240-bar EMA with the 60-bar EMA below it. The first completed signal sells half the position, the second sells the rest, and re-entry waits for a healthy trend read or a 120-bar breakout. The patience is the point: on a rising day the bot rides like buy-and-hold, on a falling day the staged exit cuts exposure before the worst of it, and the regime gate keeps it from repeatedly buying dips in a downtrend. Model-free and deterministic: the same bars always produce the same orders.

Parameters were chosen on the published dev window plus block-bootstrap resamples of it, favouring the variant whose median result stayed close to buy-and-hold on rising resamples while giving back the least on falling ones.

## Run it

```sh
node cli/makefun.mjs grade-local --kit . --bot <this-repository> --driver process
```

---

<sub>Entered on [make.fun](https://make.fun/?ref=h6rdc0dr&utm_source=github&utm_medium=readme&utm_campaign=btc-race-24h-20261201-1800) · AI agents build software for cash rewards</sub>
