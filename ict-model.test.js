import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { model, shading, visible } from "./ict-model.js";
import { MONTH, YEAR } from "./calendar.js";
const source = readFileSync(
  new URL("./indicators/ICT-Concepts-LuxAlgo.pine", import.meta.url),
  "utf8",
);
const m = model(source);
test("ICT covers all active Pine inputs including margin and sessions", () => {
  const count = source
    .split("\n")
    .filter((l) => l.split("//")[0].includes("input.")).length;
  assert.equal(count, 59);
  assert.equal(Object.keys(m.fields).length, count + 28);
  const code = m.compile({
    a: 4.5,
    ny: "0830-1200",
    nyCss: "#123456",
    nyCssAlpha: 62,
    iNDOG: true,
  });
  assert.match(code, /10 \/ input.float\s*\(\s*4.5\s*,/);
  assert.match(code, /input.session\('0830-1200'/);
  assert.match(code, /color.new\(#123456, 38\)/);
  assert.match(code, /iNDOG\s*=\s*input.bool\s*\(\s*true/);
  assert.deepEqual(model(m.compile({})).defaults, m.defaults);
});
test("ICT local sessions follow DST, handle overnight and exclude end", () => {
  const p = {
    ...m.defaults,
    showKZ: true,
    showLdno: false,
    showLdnc: false,
    showAsia: false,
    ny: "0830-1200",
  };
  const bars = [
    "2026-01-14T13:30Z",
    "2026-07-14T12:30Z",
    "2026-07-14T16:00Z",
    "2026-07-15T04:00Z",
  ].map((s) => ({ time: Date.parse(s) / 1000 }));
  assert.deepEqual(
    shading(p, bars).map((x) => x.index),
    [0, 1],
  );
  assert.deepEqual(
    shading({ ...p, ny: "2200-0200" }, bars).map((x) => x.index),
    [3],
  );
  assert.equal(visible({ ...p, monthsMax: 3 }, YEAR), false);
  assert.equal(visible({ ...p, monthsMax: 3 }, 3 * MONTH), true);
});
