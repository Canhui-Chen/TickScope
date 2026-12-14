import { PineTS } from "pinets";
import { pinePeriods, boundary } from "./calendar.js";
self.onmessage = async ({ data: { bars, symbol, period, code } }) => {
  try {
    if (
      !/^\s*\/\/@version=[56]\b/m.test(code) ||
      !/\bindicator\s*\(/.test(code)
    )
      throw Error("请使用带 //@version=5 或 6 的 indicator 脚本");
    if (/\b(?:strategy|request|import)\b\s*[.( ]/.test(code))
      throw Error("暂不支持策略、外部数据与导入");
    const input = bars.map((b) => ({
      ...b,
      openTime: b.time * 1000,
      closeTime: boundary(b.time, period, 1) * 1000 - 1,
    }));
    const ctx = await new PineTS(
      input,
      symbol,
      pinePeriods[period] ?? (period < 60 ? period + "S" : String(period / 60)),
    ).run(code);
    const objects = (name, keys) =>
      (ctx.plots["__" + name + "__"]?.data.at(-1)?.value ?? []).filter(
        (o) => o && !o._deleted && keys.every((k) => Number.isFinite(o[k])),
      );
    const graphics = {
      first: bars[0].time,
      labels: objects("labels", ["x", "y"]),
      lines: objects("lines", ["x1", "x2", "y1", "y2"]),
      boxes: objects("boxes", ["left", "right", "top", "bottom"]),
      shading: [],
      markers: [],
    };
    const numeric = [];
    const indexByTime = new Map(input.map((b, i) => [b.openTime, i]));
    for (const [name, p] of Object.entries(ctx.plots)) {
      if (name.startsWith("__")) continue;
      const style = p.options?.style;
      if (style !== "background" && style !== "shape") {
        numeric.push([name, p]);
        continue;
      }
      for (const pt of p.data) {
        if (!pt.value) continue;
        const i = indexByTime.get(pt.time);
        if (i == null) continue;
        const color = pt.options?.color ?? p.options?.color;
        if (typeof color !== "string") continue;
        if (style === "background") graphics.shading.push({ index: i, color });
        else {
          const below = p.options.location === "BelowBar";
          graphics.markers.push({
            index: i,
            price: below ? bars[i].low : bars[i].high,
            below,
            color,
          });
        }
      }
    }
    const plots = numeric
      .map(([name, p]) => ({
        name,
        color: p.options?.color,
        points: p.data
          .filter((x) => Number.isFinite(x.value) && x.time)
          .map((x) => ({ time: x.time / 1000, value: x.value })),
      }))
      .filter((p) => p.points.length);
    if (
      !plots.length &&
      !/\b(?:line\.new|box\.new|label\.new|plotshape|bgcolor)\s*\(/.test(code)
    )
      throw Error("未找到有效的数值 plot() 序列");
    postMessage({ plots, graphics, overlay: ctx.indicator.overlay });
  } catch (e) {
    postMessage({ error: e.message });
  }
};
