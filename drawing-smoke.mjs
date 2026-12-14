import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({ channel: "msedge", headless: true });
try {
  const page = await browser.newPage({
    viewport: { width: 1360, height: 820 },
  });
  page.setDefaultTimeout(3000);
  const errors = [];
  page.on("pageerror", (e) => {
    console.error(e);
    errors.push(e.message);
  });
  page.on("console", (m) => {
    if (m.type() === "error") {
      console.log(m.text());
      errors.push(m.text());
    }
  });
  await page.goto("http://127.0.0.1:8788/");
  const click = (s) => page.click(s);
  const get = () =>
    page.evaluate(() =>
      JSON.parse(
        localStorage[
          Object.keys(localStorage).find(
            (k) => k.startsWith("draw-false") && k.endsWith("NQ"),
          )
        ] || "[]",
      ),
    );
  const pt = (x, y) => page.mouse.click(x, y);
  const drag = async (x, y, u, v) => {
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(u, v, { steps: 8 });
    await page.mouse.up();
  };
  const key = (k) => page.keyboard.press(k);
  const draw = async (m, ...points) => {
    await click('[data-tool="' + m + '"]');
    for (const [x, y] of points) await pt(x, y);
  };
  const option = async (group, name) => {
    await click('[aria-label="' + group + '工具"]');
    await click('#toolMenu [aria-label="' + name + '"]');
  };
  await draw("trend", [220, 540], [610, 355]);
  await page.waitForSelector("#draw circle");
  const old = await get();
  assert.equal(old.length, 1);
  const grip = await page.locator("#draw circle").last().boundingBox();
  await drag(grip.x + 5, grip.y + 5, 670, 325);
  assert.notDeepEqual(await get(), old);
  await key("Control+z");
  assert.deepEqual(await get(), old);
  await key("Control+y");
  assert.notDeepEqual(await get(), old);
  await click("#tree");
  await click("#toolMenu button");
  await click("#clone");
  assert.equal((await get()).length, 2);
  await key("Delete");
  assert.equal((await get()).length, 1);
  await draw("level", [380, 275]);
  await click("#editCoords");
  await page.fill("#fields input[type=number]", "21848.25");
  await click("#coords .primary");
  assert.equal((await get())[1].points[0].price, 21848.25);
  await draw("fib", [555, 500], [856, 215]);
  await click("#zoneButton");
  await click("[data-zone=exchange]");
  assert.match(await page.innerText("#zoneName"), /CME/);
  await page.screenshot({ path: "drawings.png" });
  const before = await get();
  await page.getByText("5分", { exact: true }).click();
  await page.waitForSelector('[data-index="2"]');
  assert.deepEqual(await get(), before);
  await page.reload();
  await page.waitForSelector('[data-index="2"]');
  assert.match(await page.innerText("#zoneName"), /CME/);
  await click("#zoneButton");
  await page.fill("#zoneSearch", "纽约");
  await key("Enter");
  assert.match(await page.innerText("#zoneName"), /UTC-[45]/);
  await click("#hide");
  await page.waitForSelector("[data-index]", { state: "detached" });
  await click("#hide");
  await draw("text", [160, 240]);
  await page.fill("#noteText", "压力 <测试>");
  await key("Enter");
  await page.getByText("压力 <测试>", { exact: true }).waitFor();
  await click("#lockOne");
  await key("Delete");
  assert.equal((await get()).length, 4);
  await click("#lockOne");
  await key("Delete");
  await option("预测和测量", "多头仓位");
  await pt(275, 380);
  await pt(500, 220);
  await pt(460, 450);
  await page.waitForSelector('#draw [data-index="3"]');
  await option("几何图形", "画笔");
  await drag(250, 180, 520, 275);
  assert.equal((await get()).length, 5);
  await click("#tree");
  await page.screenshot({ path: "objects.png" });
  await key("Escape");
  await click("#clear");
  assert.deepEqual(await get(), []);
  await click("#undo");
  assert.equal((await get()).length, 5);
  await click("#zoneButton");
  await page.screenshot({ path: "zone.png" });
  await key("Escape");
  await click("#clear");
  const cases = [
    ["线段", "射线", 2],
    ["线段", "延长线", 2],
    ["线段", "平行通道", 3],
    ["水平与垂直线", "水平射线", 1],
    ["水平与垂直线", "垂直线", 1],
    ["水平与垂直线", "十字线", 1],
    ["几何图形", "矩形", 2],
    ["几何图形", "椭圆", 2],
    ["几何图形", "箭头", 2],
    ["预测和测量", "日期和价格范围", 2],
    ["预测和测量", "空头仓位", 3],
  ];
  for (const [group, name, count] of cases) {
    await option(group, name);
    for (const [x, y] of [
      [245, 260],
      [550, 420],
      [460, 200],
    ].slice(0, count))
      await pt(x, y);
    // Horizontal and vertical SVG strokes have a zero-area bounding box.
    // Wait for the animation frame that replaces the zero-length preview.
    await page.waitForFunction(
      () =>
        document
          .querySelector('#draw [data-index="0"] path')
          ?.getTotalLength() > 0,
    );
    assert.ok(
      await page
        .locator("#draw path")
        .first()
        .evaluate((el) => el.getTotalLength() > 0),
      name,
    );
    assert.equal((await get()).length, 1);
    await click("#clear");
  }
  await key("Alt+t");
  await pt(235, 420);
  await pt(550, 350);
  await page.waitForSelector("#draw path");
  const initial = await get();
  const originalPath = await page
    .locator("#draw path")
    .first()
    .getAttribute("d");
  await page.mouse.move(390, 555);
  await page.mouse.wheel(0, -230);
  await page.waitForFunction(
    (d) => document.querySelector("#draw path").getAttribute("d") !== d,
    originalPath,
  );
  assert.deepEqual(await get(), initial);
  await click("[data-s=ES]");
  await page.waitForSelector("#draw path", { state: "detached" });
  await click("[data-s=NQ]");
  await page.waitForSelector("#draw path");
  assert.deepEqual(await get(), initial);
  assert.deepEqual(errors, []);
  console.log("drawing and timezone tests passed");
} finally {
  await browser.close();
}
