import test from "node:test";
import assert from "node:assert/strict";
import { aggregate } from "./bars.js";
import {
  DAY,
  WEEK,
  MONTH,
  QUARTER,
  YEAR,
  ibDate,
  boundary,
  tradingDay,
  intervals,
  sourceKey,
} from "./calendar.js";
test("30m and 4h aggregate minute OHLCV at UTC boundaries", () => {
  for (const period of [1800, 14400]) {
    assert.ok(intervals.includes(period));
    assert.equal(sourceKey(period), "minutes");
    const n = period / 60;
    const minutes = Array.from({ length: n + 1 }, (_, i) => ({
      time: i * 60,
      open: i,
      high: i + 2,
      low: i - 1,
      close: i + 1,
      volume: 2,
    }));
    const bars = aggregate(minutes, period);
    assert.deepEqual(bars[0], {
      time: 0,
      open: 0,
      high: n + 1,
      low: -1,
      close: n,
      volume: 2 * n,
    });
    assert.deepEqual(bars[1], minutes[n]);
  }
});
test("IB daily dates and Monday weeks across year boundary", () => {
  assert.equal(ibDate("20261211"), Date.parse("2026-12-11T00:00Z") / 1000);
  assert.equal(boundary(ibDate("20250101"), WEEK), ibDate("20241230"));
  assert.equal(boundary(ibDate("20240229"), MONTH, 1), ibDate("20240301"));
  assert.equal(boundary(ibDate("20241201"), QUARTER, 1), ibDate("20250101"));
  assert.equal(boundary(ibDate("20241201"), YEAR, 1), ibDate("20250101"));
});
test("CME trading dates for winter and summer Sunday open", () => {
  assert.equal(
    tradingDay(Date.parse("2026-12-13T23:00Z") / 1000),
    ibDate("20261214"),
  );
  assert.equal(
    tradingDay(Date.parse("2026-07-12T22:00Z") / 1000),
    ibDate("20260713"),
  );
});
test("calendar aggregation preserves OHLCV and natural periods", () => {
  const input = [
    "20231229",
    "20240102",
    "20240103",
    "20240229",
    "20240329",
    "20240401",
  ].map((d, i) => ({
    time: ibDate(d),
    open: i + 1,
    high: i + 3,
    low: i,
    close: i + 2,
    volume: 2,
  }));
  assert.deepEqual(
    [DAY, WEEK, MONTH, QUARTER, YEAR].map((p) => aggregate(input, p).length),
    [6, 5, 5, 3, 2],
  );
  assert.deepEqual(aggregate(input, QUARTER)[1], {
    time: ibDate("20240101"),
    open: 2,
    high: 7,
    low: 1,
    close: 6,
    volume: 8,
  });
});
