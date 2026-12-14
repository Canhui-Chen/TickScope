import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({ channel: "msedge", headless: true });
try {
  const p = await browser.newPage({ viewport: { width: 1360, height: 850 } });
  p.setDefaultTimeout(6000);
  const errors = [];
  p.on("pageerror", (e) => {
    errors.push(e.message);
    console.log(e.message);
  });
  await p.goto("http://127.0.0.1:8788/#offline&ict=1");
  await p.locator("#ictState").filter({ hasText: "标签" }).waitFor();
  const eye = (k) => p.locator("[data-indicator=" + k + "]");
  for (const k of ["ema9", "ema50", "volume", "ict"]) await eye(k).click();
  await p.click("#ind");
  assert(!(await p.locator("#checks input").first().isChecked()));
  await p.keyboard.press("Escape");
  await p.click("#pine");
  await p.selectOption("#examples", { label: "RSI" });
  await p.click("#run");
  await p.locator("#result").filter({ hasText: "运行成功" }).waitFor();
  await p.click("#closeEditor");
  await p.reload();
  await p.waitForFunction(() =>
    document.querySelector("#scriptState").textContent.includes("条线"),
  );
  for (const k of ["ema9", "volume", "ict"])
    assert.equal(await eye(k).getAttribute("aria-pressed"), "false");
  const panels = () =>
    p.locator("#chart tr").evaluateAll((rows) =>
      rows
        .filter((r) => r.offsetHeight > 40)
        .map((r) => {
          const { right, top, height } = r.getBoundingClientRect();
          return { x: right - 32, y: top + height / 2 };
        }),
    );
  await p.waitForTimeout(400);
  const coords = await panels();
  console.log(coords);
  assert.equal(coords.length, 2);
  const capture = async () => {
    await p.waitForTimeout(270);
    return p
      .locator("#chart tr")
      .evaluateAll((rows) =>
        rows
          .filter((r) => r.offsetHeight > 10)
          .map((r) =>
            [...r.querySelectorAll("td")]
              .map((t) => t.querySelector("canvas")?.toDataURL() ?? "")
              .join(""),
          ),
      );
  };
  for (const [i, { x, y }] of coords.entries()) {
    await p.mouse.move(x, y);
    const start = await capture();
    await p.mouse.wheel(0, -240);
    const zoom = await capture();
    assert(start[i] !== zoom[i], "zoom " + i);
    assert(start[1 - i] === zoom[1 - i], "other pane changed");
    assert(start.at(-1) === zoom.at(-1), "time scale changed");
    await p.mouse.wheel(0, 240);
    const back = await capture();
    assert(back[i] !== zoom[i]);
    await p.mouse.dblclick(x, y);
  }
  await p.screenshot({ path: "controls-check.png" });
  await eye("pine").click();
  await p.waitForTimeout(300);
  assert.equal((await panels()).length, 1);
  await eye("pine").click();
  await p.waitForTimeout(650);
  assert.equal((await panels()).length, 2);
  await eye("ict").click();
  await p.locator("#ictState").filter({ hasText: "标签" }).waitFor();
  assert.deepEqual(errors, []);
  console.log("indicators + pane zoom OK");
} finally {
  await browser.close();
}
