import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openStore } from "./market-store.mjs";
import { planSync, utcEnd } from "./history.mjs";
const a = ["ES", "202703", "seconds"];
const bar = (time, volume = 3) => ({
  time,
  open: 100,
  low: 90,
  high: 110,
  close: 101,
  volume,
});
test("restart persists distinct prints, bars, previous close and pagination", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "tickscope-"));
  const file = join(dir, "test.db");
  let db = openStore(file);
  t.after(() => {
    db.close();
    rmSync(dir, { recursive: true, force: true });
  });
  db.quote("ES", "202703", 95);
  for (const price of [102, 102, 99])
    db.enqueue("ES", "202703", { time: 121, price, volume: 1 });
  db.enqueue("ES", "202703", { time: 122, price: 98, volume: 2 });
  db.close();
  db = openStore(file);
  assert.equal(db.stats().ticks, 4);
  assert.equal(db.summary("ES", "202703").prev, 95);
  assert.equal(db.summary("ES", "202703").tape.length, 4);
  assert.equal(db.page(...a, 122).length, 1);
  assert.equal(db.page(...a, 122)[0].volume, 3);
  assert.equal(db.page(...a, undefined, 1)[0].time, 122);
  assert.deepEqual(
    { ...db.page("ES", "202703", "minutes")[0] },
    { time: 120, open: 102, high: 102, low: 98, close: 98, volume: 5 },
  );
});
test("history idempotence, live overlap and atomic rollback", (t) => {
  const db = openStore(":memory:");
  t.after(() => db.close());
  db.enqueue("ES", "202703", { time: 123, price: 120, volume: 2 });
  for (let i = 0; i < 2; i++) db.save(...a, [bar(122), bar(123, 9)], 123);
  assert.deepEqual(
    { ...db.page(...a).at(-1) },
    { ...bar(123, 9), high: 120, close: 120 },
  );
  db.save(...a, [bar(123, 12)], 200);
  assert.equal(db.page(...a).at(-1).volume, 12);
  assert.throws(() => db.save(...a, [bar(124), bar(125, NaN)], 200));
  assert.equal(db.latest(...a), 123);
});
test("month, symbol, spot and continuous series isolation", (t) => {
  const db = openStore(":memory:");
  t.after(() => db.close());
  db.save(...a, [bar(60)], 100);
  db.save("ES", "202703", "days", [bar(86400)], 100000);
  db.save("VIX", "202703", "minutes", [bar(60)], 100);
  assert.equal(db.page("ES", "202706", "seconds").length, 0);
  assert.equal(db.page("NQ", "202703", "seconds").length, 0);
  assert.equal(db.page("ES", "202706", "days").length, 1);
  assert.equal(db.page("VIX", "202706", "minutes").length, 1);
});
test("incremental tail and backward catch-up windows", (t) => {
  const db = openStore(":memory:");
  t.after(() => db.close());
  assert.equal(planSync(db, ...a, 500).duration, "1800 S");
  db.save(...a, [bar(100)], 200);
  const job = planSync(db, ...a, 4100);
  assert.equal(job.duration, "1800 S");
  db.save(...a, [bar(2300), bar(4099)], 4100, job.window);
  assert.equal(db.pending(...a).until, 2300);
  db.save(...a, [bar(100), bar(2299)], 5000, db.pending(...a));
  assert.equal(db.pending(...a), undefined);
  assert.equal(planSync(db, ...a, 4110).duration, "60 S");
  assert.equal(utcEnd(1704067200), "20240101-00:00:00");
});
