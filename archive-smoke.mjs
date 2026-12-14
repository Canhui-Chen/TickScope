import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { symbols } from "./instruments.js";
const browser = await chromium.launch({ channel: "msedge", headless: true });
try {
  const page = await browser.newPage({
    viewport: { width: 1360, height: 820 },
  });
  page.setDefaultTimeout(6000);
  const errors = [],
    cached = new Set(),
    network = [];
  page.on("pageerror", (e) => {
    errors.push(e.message);
    console.error(e);
  });
  page.on("websocket", (ws) =>
    ws.on("framereceived", ({ payload }) => {
      const m = JSON.parse(payload);
      if (m.cached) cached.add(m.s + m.key);
      if (m.ready || m.tick || m.synced) network.push(m.s);
    }),
  );
  const click = (id) => page.click("#" + id);
  await page.goto("http://127.0.0.1:8788/#offline");
  await page.locator("#feed").filter({ hasText: "本地离线" }).waitFor();
  await page.locator("#ohlc").filter({ hasText: "收" }).waitFor();
  await click("library");
  await page.locator("#inventory tbody tr").first().waitFor();
  console.log(await page.innerText("#storageInfo"));
  assert((await page.locator("#inventory tbody tr").count()) >= 18);
  await page.screenshot({ path: "archive-check.png" });
  await page.keyboard.press("Escape");
  for (const s of symbols) {
    await page.click("[data-s=" + s + "]");
    for (const p of ["1秒", "1分", "日", "周", "月", "季", "年"]) {
      await page.getByText(p, { exact: true }).click();
      await page.locator("#ohlc").filter({ hasText: "收" }).waitFor();
    }
  }
  await page.click("[data-s=NQ]");
  await page.getByText("1分", { exact: true }).click();
  await click("older");
  await page.waitForFunction(
    () =>
      document.querySelector("#dbLabel").textContent.includes("本地") &&
      document.querySelector("#dbLabel").textContent !== "本地数据",
  );
  console.log(await page.innerText("#dbLabel"));
  await click("replay");
  const progress = () => page.inputValue("#progress");
  const n = Number(await progress());
  await click("nextBar");
  assert.equal(Number(await progress()), n + 1);
  await click("exitReplay");
  assert.equal(cached.size, 18);
  assert.deepEqual(network, []);
  assert.deepEqual(errors, []);
  console.log("offline OK", cached.size, n);
} finally {
  await browser.close();
}
