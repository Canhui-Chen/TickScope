import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({ channel: "msedge", headless: true });
try {
  const page = await browser.newPage({
    viewport: { width: 1360, height: 820 },
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.setDefaultTimeout(3500);
  await page.goto("http://127.0.0.1:8788/#offline");
  await page.locator("#ohlc").filter({ hasText: "收" }).waitFor();
  const tool = (m) => page.click('[data-tool="' + m + '"]');
  const point = (x, y) => page.mouse.click(x, y);
  const handles = () => page.locator("#draw .selected-shape .grip");
  const bounds = async () =>
    page.locator("#draw .selected-shape .hit").first().boundingBox();
  async function drag(x, y, toX, toY) {
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(toX, toY, { steps: 8 });
    await page.mouse.up();
    await page.waitForTimeout(80);
  }
  async function handle(id, x, y) {
    const b = await page
      .locator('#draw .selected-shape .grip[data-handle="' + id + '"]')
      .boundingBox();
    await drag(b.x + b.width / 2, b.y + b.height / 2, x, y);
  }
  await tool("rect");
  await point(610, 450);
  await point(280, 250);
  await handles().nth(7).waitFor();
  assert.equal(await handles().count(), 8);
  const old = await bounds();
  await handle("e", 740, 395);
  const wide = await bounds();
  assert.equal(old.x, wide.x);
  assert.equal(old.y, wide.y);
  assert.equal(old.height, wide.height);
  assert(wide.width > old.width + 100);
  await handle("nw", 190, 205);
  const big = await bounds();
  assert(big.height > old.height + 25);
  assert(big.x < old.x - 60);
  await page.mouse.dblclick(405, 320);
  await page.fill("#noteText", "上方供给区");
  await page.keyboard.press("Shift+Enter");
  await page.keyboard.insertText("等待回踩");
  await page.selectOption("#noteSize", "18");
  await page.check("#noteBold");
  await page.keyboard.press("Enter");
  await page.locator("#draw .annotation").first().waitFor();
  assert.equal(await page.locator("#draw .annotation").count(), 2);
  await drag(350, 265, 390, 295);
  assert((await bounds()).x > big.x + 20);
  await page.keyboard.press("Control+z");
  await page.click("#tree");
  await page.click("#toolMenu button");
  await page.waitForTimeout(100);
  await page.screenshot({ path: "resize-check.png" });
  await tool("trend");
  await point(200, 600);
  await point(490, 510);
  await page.locator('#draw .selected-shape .grip[data-handle="1"]').waitFor();
  await page.waitForTimeout(100);
  const first = await bounds();
  await point(820, 420);
  await page.waitForTimeout(80);
  await drag(first.x + first.width, first.y, 690, 500);
  const longer = await bounds();
  assert.equal(longer.x, first.x);
  assert(longer.width > first.width + 130);
  await page.click("#rename");
  await page.fill("#noteText", "支撑线");
  await page.click("#note .primary");
  await page.getByText("支撑线", { exact: true }).waitFor();
  await page.reload();
  await page.getByText("支撑线", { exact: true }).waitFor();
  await page.getByText("等待回踩", { exact: true }).waitFor();
  await page.getByText("支撑线", { exact: true }).dblclick();
  await page.fill("#noteText", "");
  await page.click("#note .primary");
  await page
    .getByText("支撑线", { exact: true })
    .waitFor({ state: "detached" });
  assert.deepEqual(errors, []);
  console.log("resize, text, undo, reload OK");
} finally {
  await browser.close();
}
