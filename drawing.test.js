import test from "node:test";
import assert from "node:assert/strict";
import { formatter, parseWallTime } from "./timezone.js";
import { logicalAt, timeAt } from "./shapes.js";
test("CME and New York switch summer time, Shanghai does not", () => {
  for (const [tz, winter, summer] of [
    ["America/Chicago", "06:00", "07:00"],
    ["America/New_York", "07:00", "08:00"],
    ["Asia/Shanghai", "20:00", "20:00"],
  ]) {
    const { stamp } = formatter(tz);
    assert.equal(stamp(Date.UTC(2026, 0, 1, 12) / 1000).slice(11, 16), winter);
    assert.equal(stamp(Date.UTC(2026, 6, 1, 12) / 1000).slice(11, 16), summer);
  }
});
test("nonexistent and repeated CME wall times", () => {
  const { stamp } = formatter("America/Chicago");
  for (const h of [6, 7]) {
    const original = Date.UTC(2026, 10, 1, h, 30) / 1000;
    assert.equal(parseWallTime("2026-11-01T01:30", stamp, original), original);
    assert.equal(parseWallTime("2026-03-08T02:30", stamp, original), null);
  }
});
test("cross-interval anchor placement, compressed session gap and future space", () => {
  const rows = [0, 60, 120, 3600, 3660].map((time) => ({ time }));
  for (const t of [-120, 30, 90, 120, 3600, 3660, 3900])
    assert.equal(timeAt(rows, logicalAt(rows, t, 60), 60), t);
  assert.equal(logicalAt(rows, 3600, 60), 3);
});
