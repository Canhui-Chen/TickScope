import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const ib = process.argv.includes("--ib");
const browser = await chromium.launch({ channel: "msedge", headless: true });
try {
  const page = await browser.newPage({
    viewport: { width: 1360, height: 820 },
  });
  page.setDefaultTimeout(5000);
  const errors = [];
  page.on("pageerror", (e) => {
    console.log(e);
    errors.push(e.message);
  });
  page.on("console", (m) => {
    if (m.type() === "error") console.log(m.text());
  });
  page.on("websocket", (ws) =>
    ws.on("framereceived", ({ payload }) => {
      const m = JSON.parse(payload);
      if (m.key === "days")
        console.log(m.s, m.rows.length, m.rows[0]?.time, m.rows.at(-1)?.time);
      if (m.dailyError) console.error(m.dailyError);
    }),
  );
  const click = (id) => page.click("#" + id);
  const text = (id) => page.innerText("#" + id);
  const button = (name) => page.getByText(name, { exact: true }).click();
  const value = async () => Number(await page.inputValue("#progress"));
  await page.goto("http://127.0.0.1:8788/" + (ib ? "#ib=7496" : ""));
  for (const s of ib ? ["NQ", "ES"] : ["NQ"]) {
    if (s === "ES") await page.click("[data-s=ES]");
    for (const p of ["日", "周", "月", "季", "年"]) {
      await button(p);
      await page.waitForFunction(
        () => document.querySelector("#ohlc").innerText.includes("收"),
        null,
        { timeout: 70000 },
      );
      console.log(s, p, await text("ohlc"));
      await click("replay");
      assert.ok(!(await page.isVisible("aside")));
      const v = await value(),
        bar = await text("ohlc");
      await click("nextBar");
      assert.equal(await value(), v + 1);
      await click("backBar");
      assert.equal(await value(), v);
      assert.equal(await text("ohlc"), bar);
      await click("exitReplay");
    }
  }
  await button("月");
  await click("replay");
  await page.fill("#replayDate", "2025-02-18");
  assert.equal(await text("replayTime"), "2025-02");
  await click("chooseBar");
  await page.mouse.click(650, 420);
  const start = await value();
  console.log("picked", start, await text("barCount"));
  assert(start > 1);
  await page.selectOption("#speed", "5");
  await click("playBars");
  await page.waitForFunction(
    (v) => Number(document.getElementById("progress").value) > v,
    start,
  );
  await click("playBars");
  await page.mouse.move(5, 5);
  await page.screenshot({ path: ib ? "replay-ib.png" : "replay.png" });
  await click("exitReplay");
  await button("1秒");
  await page.waitForFunction(() => !document.getElementById("replay").disabled);
  await click("replay");
  const frozen = await text("ohlc");
  await page.waitForTimeout(1300);
  assert.equal(await text("ohlc"), frozen);
  await click("exitReplay");
  await button("1分");
  await page.waitForFunction(() =>
    document.getElementById("ohlc").innerText.includes("收"),
  );
  await click("replay");
  await page.locator("#progress").fill("5");
  await page.mouse.click(3, 3);
  await page.keyboard.press("ArrowRight");
  assert.equal(await value(), 6);
  await click("exitReplay");
  assert(await page.isVisible("aside"));
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
