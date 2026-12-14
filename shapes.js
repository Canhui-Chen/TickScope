import { bounds, grips } from "./resize.js";
export { logicalAt, timeAt } from "./resize.js";
export const names = {
  cross: "十字光标",
  trend: "趋势线",
  ray: "射线",
  extended: "延长线",
  level: "水平线",
  hray: "水平射线",
  vertical: "垂直线",
  crossline: "十字线",
  channel: "平行通道",
  fib: "斐波那契回撤",
  rect: "矩形",
  ellipse: "椭圆",
  arrow: "箭头",
  brush: "画笔",
  text: "文本",
  measure: "日期和价格范围",
  long: "多头仓位",
  short: "空头仓位",
};
const escape = (s) =>
  s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
const f = (n) => n.toFixed(2);
export function shape(item, points, { w, h, selected, stamp, tick = 0.25 }) {
  const { mode: m, color: c, width, dash, points: anchors } = item;
  const [a, b = a, d = b] = points;
  const dx = b.x - a.x,
    dy = b.y - a.y;
  const left = Math.min(a.x, b.x),
    top = Math.min(a.y, b.y);
  const path = (data, fill = "none", color = c) =>
    `<path d="${data}" stroke="${color}" fill="${fill}"/><path class="hit" d="${data}" stroke="transparent" stroke-width="12" stroke-dasharray="none" fill="none"/>`;
  const line = (x, y, u, v, color) =>
    path(`M${x},${y}L${u},${v}`, "none", color);
  const label = (x, y, text, color = c) =>
    `<text x="${Math.max(3, Math.min(w - text.length * 7 - 6, x))}" y="${Math.max(14, Math.min(h - 4, y))}" stroke="#ffffff" stroke-width="3" paint-order="stroke" fill="${color}">${escape(text)}</text>`;
  const box = (y, v, color) =>
    path(`M${a.x} ${y} H${b.x} V${v} H${a.x}Z`, color + "30", color);
  const horizontal = (x) =>
    line(x, a.y, w, a.y) + label(w - 68, a.y - 5, f(anchors[0].price));
  const vertical = () =>
    line(a.x, 0, a.x, h) +
    label(a.x + 5, h - 7, stamp(anchors[0].time).slice(5));
  let body = "";
  switch (m) {
    case "level":
      body = horizontal(0);
      break;
    case "hray":
      body = horizontal(a.x);
      break;
    case "vertical":
      body = vertical();
      break;
    case "crossline":
      body = vertical() + horizontal(0);
      break;
    case "rect":
      body = box(a.y, b.y, c);
      break;
    case "ellipse":
      body = path(
        `M${left} ${top + Math.abs(dy) / 2}a${Math.abs(dx) / 2} ${Math.abs(dy) / 2} 0 1 0 ${Math.abs(dx)} 0a${Math.abs(dx) / 2} ${Math.abs(dy) / 2} 0 1 0 ${-Math.abs(dx)} 0`,
        c + "20",
      );
      break;
    case "channel": {
      const shift = d.y - a.y - ((d.x - a.x) * dy) / (dx || 1);
      body =
        path(
          `M${a.x} ${a.y} L${b.x} ${b.y}v${shift}l${-dx} ${-dy}Z`,
          c + "22",
        ) + line(a.x, a.y + shift / 2, b.x, b.y + shift / 2);
      break;
    }
    case "brush":
      body = path("M" + points.map((p) => p.x + "," + p.y).join("L"));
      break;
    case "text":
      body = "";
      break;
    case "fib": {
      const ratios = [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1];
      const colors = [
        c,
        "#d6414f",
        "#b66e00",
        "#01865c",
        "#058087",
        "#2e65db",
        c,
      ];
      ratios.forEach((r, i) => {
        const y = b.y - r * dy;
        const price =
          anchors[1].price + (anchors[0].price - anchors[1].price) * r;
        if (i)
          body += `<rect x="${left}" y="${Math.min(y, b.y - ratios[i - 1] * dy)}" width="${Math.abs(dx)}" height="${Math.abs(dy) * (r - ratios[i - 1])}" fill="${colors[i]}18" stroke="none"/>`;
        body +=
          line(a.x, y, b.x, y, colors[i]) +
          label(left + 3, y - 4, r + " (" + f(price) + ")", colors[i]);
      });
      break;
    }
    case "measure": {
      const diff = anchors[1].price - anchors[0].price;
      const seconds = Math.abs(anchors[1].time - anchors[0].time);
      const duration =
        [
          Math.floor(seconds / 3600) + "h",
          Math.floor((seconds % 3600) / 60) + "m",
          (seconds % 60) + "s",
        ]
          .filter((v) => !v.startsWith("0"))
          .join(" ") || "0s";
      body =
        box(a.y, b.y, c) +
        label(
          left,
          top - 24,
          f(diff) +
            " (" +
            f((diff / anchors[0].price) * 100) +
            "%)  " +
            Math.round(diff / tick) +
            " 跳",
        ) +
        label(
          left,
          top - 7,
          Math.abs(Math.round(b.index - a.index)) + " 根  " + duration,
        );
      break;
    }
    case "long":
    case "short": {
      const gain = Math.abs(anchors[1].price - anchors[0].price),
        risk = Math.abs(anchors[2].price - anchors[0].price);
      body =
        box(a.y, b.y, "#00846e") +
        box(a.y, d.y, "#d4354b") +
        line(a.x, a.y, b.x, a.y) +
        label(
          left,
          a.y - 5,
          "入场 " +
            f(anchors[0].price) +
            "  盈亏比 " +
            (risk ? f(gain / risk) : "—"),
        ) +
        label(left, b.y - 5, "目标 " + f(anchors[1].price), "#00846e") +
        label(left, d.y - 5, "止损 " + f(anchors[2].price), "#d4354b");
      break;
    }
    default: {
      const n =
        (2 * (w + h + Math.abs(a.x) + Math.abs(a.y))) /
        Math.max(1, Math.hypot(dx, dy));
      const start = m === "extended" ? -n : 0,
        end = ["extended", "ray"].includes(m) ? n : 1;
      body = line(
        a.x + dx * start,
        a.y + dy * start,
        a.x + dx * end,
        a.y + dy * end,
      );
      if (m === "arrow") {
        const angle = Math.atan2(dy, dx);
        for (const s of [-0.48, 0.48])
          body += line(
            b.x,
            b.y,
            b.x - 13 * Math.cos(angle + s),
            b.y - 13 * Math.sin(angle + s),
          );
      }
    }
  }
  if (item.text) {
    const area = bounds(points);
    let x = area.cx,
      y = area.cy;
    const size = item.fontSize || 14,
      lines = item.text.split("\n");
    if (["level", "hray", "vertical", "crossline", "text"].includes(m)) {
      x = m === "level" ? w / 2 : m === "hray" ? (a.x + w) / 2 : a.x;
      y = m === "vertical" ? h / 2 : a.y;
    } else if (["trend", "arrow", "ray", "extended", "channel"].includes(m)) {
      x = (a.x + b.x) / 2;
      y = (a.y + b.y) / 2;
    }
    const align = item.align || (m === "text" ? "start" : "middle");
    if (!["level", "vertical", "hray", "crossline", "text"].includes(m)) {
      if (align === "start") x = area.left + 7;
      if (align === "end") x = area.right - 7;
    }
    const position =
      item.position ||
      (m === "text" || ["rect", "ellipse", "brush"].includes(m)
        ? "middle"
        : "above");
    const edge = [
      "rect",
      "ellipse",
      "measure",
      "fib",
      "brush",
      "long",
      "short",
    ].includes(m);
    const gap = size * 1.32;
    if (position === "above") y = (edge ? area.top : y) - 8 - size / 2;
    if (position === "below") y = (edge ? area.bottom : y) + 8 + size / 2;
    y -=
      (lines.length - 1) *
      gap *
      (position === "above" ? 1 : position === "middle" ? 0.5 : 0);
    const ink = item.textColor || c;
    body += lines
      .map(
        (str, i) =>
          '<text class="annotation" x="' +
          x +
          '" y="' +
          (y + i * gap) +
          '" text-anchor="' +
          align +
          '" dominant-baseline="central" style="font-size:' +
          size +
          "px;font-weight:" +
          (item.bold ? 700 : 500) +
          '" stroke="white" stroke-width="3" paint-order="stroke" fill="' +
          ink +
          '">' +
          escape(str) +
          "</text>",
      )
      .join("");
  }
  const controls = item.locked
    ? ""
    : grips(m, points)
        .map(
          ({ id, x, y, cursor }) =>
            '<circle class="grip-area" data-handle="' +
            id +
            '" cx="' +
            x +
            '" cy="' +
            y +
            '" r="10" style="cursor:' +
            cursor +
            '" fill="transparent"/><circle class="grip" data-handle="' +
            id +
            '" cx="' +
            x +
            '" cy="' +
            y +
            '" r="5" style="cursor:' +
            cursor +
            '" stroke="#2962df" stroke-width="2" fill="white"/>',
        )
        .join("");
  return (
    `<g stroke-width="${width}" stroke-linejoin="round" stroke-linecap="round" stroke-dasharray="${dash}">${body}</g>` +
    controls
  );
}
