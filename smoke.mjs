import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({ channel: "msedge", headless: true });
try {
  const page = await browser.newPage({
    viewport: { width: 1360, height: 820 },
  });
  page.setDefaultTimeout(5000);
  const errors = [];
  page.on("pageerror", (e) => {
    console.error(e);
    errors.push(e.message);
  });
  page.on("console", (m) => {
    if (m.type() === "error") console.error(m.text().slice(0, 200));
  });
  await page.goto("http://127.0.0.1:8788");
  await page.waitForSelector("#watch button");
  const shot = (path) => page.screenshot({ path });
  await shot("preview.png");
  await page.getByText("1秒", { exact: true }).click();
  await page.locator("[data-s=ES]").click();
  assert.match(await page.innerText("#caption"), /ES.*1秒/s);
  await page.click("#pine");
  for (const label of ["EMA", "RSI", "布林带"]) {
    await page.selectOption("#examples", { label });
    await page.click("#run");
    await page.waitForFunction(
      () => !document.querySelector("#result").innerText.includes("计算中"),
    );
    const result = await page.innerText("#result");
    console.log(label, result);
    assert.match(result, /运行成功/);
    if (label === "RSI") await shot("rsi.png");
  }
  await page.click("#stop");
  await page.click("#closeEditor");
  await page.click("#feed");
  await page.selectOption("#port", "4002");
  await page.click("[value=ib]");
  await page.waitForSelector("#notice:not(:empty)", { timeout: 16000 });
  console.log(await page.innerText("#notice"));
  await page.click("#feed");
  await page.click("[value=demo]");
  await page.waitForSelector("#watch button");
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
