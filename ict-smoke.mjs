import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const ib = process.argv.includes("--ib");
const browser = await chromium.launch({ channel: "msedge", headless: true });
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 850 },
  });
  page.setDefaultTimeout(12000);
  const errors = [];
  page.on("pageerror", (e) => {
    console.log(e.message);
    errors.push(e.message);
  });
  page.on("console", (m) => {
    if (m.type() === "error") console.log(m.text());
  });
  await page.goto("http://127.0.0.1:8788/" + (ib ? "#ib=7496&ict=1" : ""));
  const click = (id) => page.click("#" + id);
  const wait = async () => {
    await page.waitForFunction(
      () =>
        !document.querySelector("#ictState").innerText.match(/计算中|等待行情/),
      null,
      { timeout: 30000 },
    );
    const state = await page.innerText("#ictState");
    console.log(state);
    assert.match(state, /标签/);
    return state;
  };
  await page.waitForFunction(
    () => document.querySelector("#ohlc").innerText.includes("收"),
    null,
    { timeout: 45000 },
  );
  await click("ind");
  if (ib) assert(await page.isChecked("#ictEnabled"));
  await page.check("#ictEnabled");
  await page.keyboard.press("Escape");
  const state = await wait();
  assert.match(state, /[1-9]\d* (线|区|标签)/);
  await page.mouse.move(5, 5);
  await page.waitForTimeout(250);
  await page.screenshot({ path: ib ? "ict-ib.png" : "ict.png" });
  if (!ib) {
    await click("ind");
    await click("ictSettings");
    await page.check('input[name="showKZ"]');
    await page.selectOption("[name=i_mode]", "Historical");
    await click("ictApply");
    await wait();
    await page.reload();
    await wait();
    await click("pine");
    await click("run");
    await page.waitForFunction(() =>
      document.querySelector("#result").innerText.includes("运行成功"),
    );
    await click("closeEditor");
    await page.click("[data-s=MNQ]");
    await wait();
    await page.getByText("1秒", { exact: true }).click();
    await wait();
    await click("replay");
    await wait();
    await click("backBar");
    await wait();
    await click("exitReplay");
    await click("ind");
    await page.uncheck("#ictEnabled");
    assert.equal(await page.isVisible("#ictState"), false);
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
