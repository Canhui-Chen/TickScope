import test from "node:test";
import assert from "node:assert/strict";
import { specs, contract, symbols } from "./instruments.js";
import { demo, empty } from "./bars.js";
test("CME quarterly and continuous contracts use correct multipliers and tick values", () => {
  for (const [s, value] of Object.entries({
    NQ: 5,
    ES: 12.5,
    MES: 1.25,
    MNQ: 0.5,
  })) {
    const c = contract(s, "202703");
    assert.equal(c.multiplier * specs[s].tick, value);
    assert.equal(c.secType, "FUT");
    assert.equal(c.lastTradeDateOrContractMonth, "202703");
    assert.equal(contract(s).secType, "CONTFUT");
    assert.ok(!("lastTradeDateOrContractMonth" in contract(s)));
  }
});
test("CBOE indices have neither expiry nor multiplier, including daily history", () => {
  for (const symbol of ["SPX", "VIX"]) {
    assert.deepEqual(contract(symbol, "202703"), {
      symbol,
      currency: "USD",
      exchange: "CBOE",
      secType: "IND",
    });
    assert.deepEqual(contract(symbol), contract(symbol, "202703"));
  }
});
test("six independent data sets, no fabricated index volume", () => {
  const data = demo();
  assert.deepEqual(Object.keys(empty()), symbols);
  assert.equal(new Set(symbols.map((s) => data[s].tape)).size, 6);
  for (const s of symbols) {
    for (const k of ["seconds", "minutes", "days"]) {
      const rows = data[s][k];
      assert.ok(rows.length > 0);
      assert.ok(
        rows.every((b) => b.low > 0 && b.high >= b.close && b.low <= b.open),
      );
      if (specs[s].index) assert.ok(rows.every((b) => b.volume === 0));
    }
  }
});
