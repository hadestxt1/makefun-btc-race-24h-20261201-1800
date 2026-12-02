// CBBTC 24h race bot — patient trend holder with two-stage exits.
//
// Shape of the strategy (all decisions on 1-minute closes, deterministic):
//   * Open a full position on the second bar and simply hold it.
//   * An exit signal needs three consecutive bars of evidence: the close
//     under a 3.5% trailing stop from the running peak, under a 4% hard
//     stop from the entry fill, or under 99% of the 240-bar EMA while the
//     60-bar EMA sits below it. The first time the signal completes, only
//     half the position is sold; if it completes again, the rest goes.
//   * After a half sale, the sold half is bought back once the trend reads
//     healthy again (60-bar EMA above the 240-bar EMA, close above both).
//   * Fully flat, the bot waits out a 30-bar cooldown and re-enters on the
//     same healthy-trend read or on a close above the prior 120-bar high.
//
// The patience is the point: on a rising day the bot rides like buy-and-hold,
// on a falling day the staged exit cuts exposure before the worst of it,
// and the regime gate keeps it from repeatedly buying dips in a downtrend.

import { runBars } from './vendor/makefun-bars.ts';
import type { BarsState, Batch, OrderInput } from './vendor/makefun-bars.ts';

const SYMBOL = 'CBBTC';
const TRAIL = 0.035;
const HARD_STOP = 0.04;
const TREND_BAND = 0.99;
const CONFIRM_BARS = 3;
const COOLDOWN_BARS = 30;
const DONCHIAN_SPAN = 120;
const SLIPPAGE_BPS = 400;
const MIN_CASH_UNITS = 10_000_000n; // 10 USDC in quote units

class Ema {
  alpha: number;
  span: number;
  seedSum = 0;
  seen = 0;
  value: number | null = null;

  constructor(span: number) {
    this.span = span;
    this.alpha = 2 / (span + 1);
  }

  push(x: number): void {
    this.seen += 1;
    if (this.value === null) {
      this.seedSum += x;
      if (this.seen === this.span) this.value = this.seedSum / this.span;
      return;
    }
    this.value += this.alpha * (x - this.value);
  }
}

const emaFast = new Ema(60);
const emaSlow = new Ema(240);
const recentHighs: number[] = [];

let barIndex = -1; // 0-based index of the bar being decided on
let peak = 0;
let entryPrice = 0;
let signalStreak = 0;
let soldHalf = false;
let exitedOnce = false;
let cooldownUntil = -1;

function priceOf(state: BarsState, raw: string): number {
  const scale = state.symbols.get(SYMBOL)?.price_scale ?? 5;
  return Number(BigInt(raw)) / 10 ** scale;
}

function trendHealthy(close: number): boolean {
  return emaFast.value !== null && emaSlow.value !== null
    && emaFast.value > emaSlow.value && close > emaFast.value;
}

function trendBroken(close: number): boolean {
  return emaFast.value !== null && emaSlow.value !== null
    && close < emaSlow.value * TREND_BAND && emaFast.value < emaSlow.value;
}

function breakout(close: number): boolean {
  if (recentHighs.length < DONCHIAN_SPAN) return false;
  let hi = 0;
  for (const h of recentHighs) if (h > hi) hi = h;
  return close > hi;
}

function buyOrder(state: BarsState): OrderInput[] {
  if (state.cash < MIN_CASH_UNITS) return [];
  const notional = (state.cash * 98n) / 100n;
  if (notional < 1_000_000n) return [];
  return [{ side: 'buy', symbol: SYMBOL, notional_quote_units: notional, max_slippage_bps: SLIPPAGE_BPS }];
}

function sellOrder(qty: bigint): OrderInput[] {
  if (qty <= 0n) return [];
  return [{ side: 'sell', symbol: SYMBOL, qty, max_slippage_bps: SLIPPAGE_BPS }];
}

await runBars({
  onBatch(state: BarsState, batch: Batch): OrderInput[] {
    // Fold this batch's fills into the strategy memory first: they landed
    // at this bar's open, before the decision below.
    for (const fill of batch.fills) {
      if (fill.symbol !== SYMBOL || fill.status !== 'filled') continue;
      const px = priceOf(state, fill.price);
      if (fill.side === 'buy') {
        if (entryPrice === 0) entryPrice = px;
        if (px > peak) peak = px;
      } else {
        exitedOnce = true;
        cooldownUntil = barIndex + 1 + COOLDOWN_BARS;
        signalStreak = 0;
        if (!soldHalf) {
          peak = 0;
          entryPrice = 0;
        }
      }
    }

    const bar = batch.bars.find((b) => b.symbol === SYMBOL);
    if (bar === undefined) return [];
    barIndex += 1;

    const close = priceOf(state, bar.c);
    const high = priceOf(state, bar.h);
    emaFast.push(close);
    emaSlow.push(close);

    if (state.warmingUp || batch.seq >= 1439) {
      recentHighs.push(high);
      if (recentHighs.length > DONCHIAN_SPAN) recentHighs.shift();
      return [];
    }

    const qty = state.positions.get(SYMBOL)?.qty ?? 0n;
    let orders: OrderInput[] = [];

    if (qty > 0n) {
      if (close > peak) peak = close;
      const signal = close < peak * (1 - TRAIL)
        || close < entryPrice * (1 - HARD_STOP)
        || trendBroken(close);
      signalStreak = signal ? signalStreak + 1 : 0;

      if (signalStreak >= CONFIRM_BARS) {
        signalStreak = 0;
        if (!soldHalf) {
          soldHalf = true;
          orders = sellOrder(qty / 2n);
        } else {
          soldHalf = false;
          orders = sellOrder(qty);
        }
      } else if (soldHalf && trendHealthy(close)) {
        soldHalf = false;
        orders = buyOrder(state);
      }
    } else if (barIndex >= cooldownUntil) {
      if (!exitedOnce) {
        if (barIndex >= 1) orders = buyOrder(state);
      } else if (trendHealthy(close) || breakout(close)) {
        orders = buyOrder(state);
      }
    }

    recentHighs.push(high);
    if (recentHighs.length > DONCHIAN_SPAN) recentHighs.shift();
    return orders;
  },
});
