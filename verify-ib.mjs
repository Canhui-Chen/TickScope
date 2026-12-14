import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { symbols, specs } from "./instruments.js";
const browser = await chromium.launch({ channel: "msedge", headless: true });
try {
  const page = await browser.newPage({
    viewport: { width: 1360, height: 820 },
  });
  const errors = [],
    received = {};
  page.on("pageerror", (e) => {
    console.error(e);
    errors.push(e.message);
  });
  page.on("websocket", (ws) =>
    ws.on("framereceived", ({ payload }) => {
      const m = JSON.parse(payload);
      if (m.error || m.dailyError) console.warn(m.error || m.dailyError);
      if (m.synced && m.rows) received[m.s + m.key] = m.rows.length;
    }),
  );
  await page.goto("http://127.0.0.1:8788/#ib=7496");
  for (
    let i = 0;
    i < 110 && Object.keys(received).length < symbols.length * 3;
    i++
  )
    await new Promise((resolve) => setTimeout(resolve, 1000));
  console.log(received);
  assert.equal(Object.keys(received).length, symbols.length * 3);
  for (const s of symbols) {
    await page.locator("[data-s=" + s + "]").click();
    for (const p of ["1秒", "1分"]) {
      await page.getByText(p, { exact: true }).click();
      await page.waitForFunction(() =>
        document.getElementById("ohlc").innerText.includes("收"),
      );
      console.log(s, p, await page.innerText("#ohlc"));
      assert.equal(
        (await page.innerText("#ohlc")).includes("量"),
        !specs[s].index,
      );
      assert.equal(
        (await page.innerText("#detail")).includes("每跳价值"),
        !specs[s].index,
      );
    }
    if (!["NQ", "ES"].includes(s)) {
      await page.getByText("日", { exact: true }).click();
      await page.waitForFunction(
        () => document.querySelector("#ohlc").innerText.includes("收"),
        null,
        { timeout: 68000 },
      );
      console.log(s, received[s + "days"], await page.innerText("#ohlc"));
      assert(received[s + "days"] > 1);
      await page.click("#replay");
      const start = Number(await page.inputValue("#progress"));
      await page.click("#nextBar");
      assert.equal(Number(await page.inputValue("#progress")), start + 1);
      await page.click("#exitReplay");
      await page.getByText("1分", { exact: true }).click();
    }
  }
  await page.mouse.move(5, 5);
  await page.screenshot({ path: "indices.png" });
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
