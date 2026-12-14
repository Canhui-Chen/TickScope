import test from "node:test";
import assert from "node:assert/strict";
import { trade, empty, aggregate, quarter } from "./bars.js";
test("ticks align to second, minute and 5 second boundaries", () => {
  const q = empty().NQ;
  for (const [time, price] of [
    [58, 10],
    [58, 12],
    [59, 9],
    [60, 11],
    [59, 20],
  ])
    trade(q, { time, price, volume: 2 });
  assert.equal(q.seconds.length, 3);
  assert.deepEqual(q.minutes[0], {
    time: 0,
    open: 10,
    high: 12,
    low: 9,
    close: 9,
    volume: 6,
  });
  assert.equal(aggregate(q.seconds, 5)[0].time, 55);
  assert.deepEqual(aggregate(q.seconds, 60), q.minutes);
});
test("quarter rollover", () => {
  assert.equal(quarter(new Date(2026, 11, 10)), "202612");
  assert.equal(quarter(new Date(2026, 11, 13)), "202703");
});

test("overlapping historical snapshot preserves live close and range", async () => {
  const { mergeHistory } = await import("./bars.js");
  const old = { time: 60, open: 10, high: 15, low: 7, close: 10, volume: 20 };
  const fresh = { time: 60, open: 10, high: 17, low: 10, close: 16, volume: 5 };
  assert.deepEqual(mergeHistory([old], [fresh]), [
    { ...old, close: 16, high: 17 },
  ]);
});
