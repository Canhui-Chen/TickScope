import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({ channel: "msedge", headless: true });
try {
  const page = await browser.newPage({
    viewport: { width: 1360, height: 1180 },
  });
  page.setDefaultTimeout(6500);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const click = (s) => page.click("#" + s);
  const tab = (s) => page.locator("#ictTabs").getByText(s).click();
  const shot = (name) =>
    page.locator("#ictDialog").screenshot({ path: name + ".png" });
  await page.goto("http://127.0.0.1:8788/#offline&ict=1");
  await page.locator("#ictState").filter({ hasText: "标签" }).waitFor();
  await click("ictState");
  await shot("ict-top");
  await page.selectOption("#ictPreset", "reference");
  assert.equal(await page.inputValue("[name=ldn_close1]"), "19:00");
  await shot("ict-reference");
  await page.check("[name=iNDOG]");
  await page.check("[name=showKZ]");
  await page.fill("[name=ny0]", "08:30");
  await page.fill("[name=ny1]", "12:00");
  await page.fill("[name=a]", "4.5");
  await page.fill("[name=visBxs]", "4");
  await page.click("[data-key=cFVGbl]");
  await page.fill("#ictRGB", "#223344");
  await page.fill("#ictAlpha", "65");
  await click("ictColorOK");
  await page
    .locator("#ictBody")
    .evaluate((e) => (e.scrollTop = e.scrollHeight));
  await shot("ict-bottom");
  await tab("样式");
  await page.uncheck("[name=lines]");
  await tab("可见范围");
  await page.uncheck("[name=seconds]");
  await page.selectOption("#ictPreset", "save");
  await click("ictApply");
  await page.locator("#ictState").filter({ hasText: "· 0 线" }).waitFor();
  await page.getByText("1秒", { exact: true }).click();
  assert.match(await page.innerText("#ictState"), /隐藏/);
  await page.reload();
  await click("ictState");
  assert.equal(await page.inputValue("[name=ny0]"), "08:30");
  assert.match(
    await page.getAttribute("[data-key=cFVGbl]", "title"),
    /#223344 · 65%/,
  );
  await page.selectOption("#ictPreset", "reset");
  assert.equal(await page.inputValue("[name=ny0]"), "07:00");
  await page.selectOption("#ictPreset", "load");
  assert.equal(await page.inputValue("[name=ny0]"), "08:30");
  await page.fill("[name=ny0]", "10:00");
  await click("ictCancel");
  await click("ictState");
  assert.equal(await page.inputValue("[name=ny0]"), "08:30");
  assert.deepEqual(errors, []);
  console.log("ICT settings OK");
} finally {
  await browser.close();
}
