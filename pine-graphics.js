import { logicalAt } from "./shapes.js";

// Keep Pine hues and opacity, but darken bright strokes on the white canvas.
export function chartInk(color, limit = 148) {
  if (!/^#[0-9a-f]{6}([0-9a-f]{2})?$/i.test(color)) return color;
  const rgb = color
    .slice(1, 7)
    .match(/../g)
    .map((v) => parseInt(v, 16));
  const brightness = 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
  if (brightness <= limit) return color;
  return (
    "#" +
    rgb
      .map((v) =>
        Math.round((v * limit) / brightness)
          .toString(16)
          .padStart(2, "0"),
      )
      .join("") +
    color.slice(7)
  );
}

// Keep the script's bar_index origin, even when it was run over a trailing
// window and more ticks have arrived while the worker was calculating.
export function createGraphics(chart, series, bars, interval) {
  let data,
    redraw = () => {};
  const scale = chart.timeScale();
  const renderer = {
    draw(target) {
      if (!data || !bars().length) return;
      target.useMediaCoordinateSpace(
        ({ context: c, mediaSize: { width, height } }) => {
          const rows = bars(),
            price = series(),
            step = interval();
          const theme = data.style ?? {};
          const ink = (clr, limit) =>
            theme.contrast === false ? clr : chartInk(clr, limit);
          const origin = logicalAt(rows, data.first, step);
          const x = (n, loc) =>
            scale.logicalToCoordinate(
              loc === "bt" ? logicalAt(rows, n / 1000, step) : origin + n,
            );
          const y = (n) => price.priceToCoordinate(n);
          const valid = (...values) => values.every(Number.isFinite);
          const color = (v) =>
            typeof v === "string" && v !== "transparent" && v !== "na";
          function pen(clr, style, size) {
            c.strokeStyle = ink(clr);
            c.lineWidth = Math.max(1, size || 1) * (theme.stroke ?? 1);
            c.setLineDash(
              style?.includes("dotted")
                ? [2, 3]
                : style?.includes("dashed")
                  ? [6, 4]
                  : [],
            );
          }
          function text(value, l, t, clr, align = "center", size = "tiny") {
            if (!value || !color(clr) || !valid(l, t)) return;
            c.font =
              (theme.font ?? 11) +
              (size === "tiny" ? 0 : 1) +
              "px Segoe UI, sans-serif";
            c.textAlign = align;
            c.textBaseline = "middle";
            c.setLineDash([]);
            c.lineWidth = 2.5;
            c.strokeStyle = "#fffffff2";
            c.strokeText(value, l, t);
            c.fillStyle = ink(theme.font ? clr : clr.slice(0, 7), 102);
            c.fillText(value, l, t);
          }
          c.save();
          c.globalAlpha = (theme.opacity ?? 100) / 100;
          const spacing = scale.options().barSpacing;
          for (const b of data.shading) {
            const l = x(b.index, "bi") - spacing / 2;
            if (l > width || l + spacing < 0) continue;
            c.fillStyle = b.color;
            c.fillRect(l, 0, spacing + 0.3, height);
          }
          for (const b of data.boxes) {
            const l = x(b.left, b.xloc),
              r = b.extend === "r" ? width : x(b.right, b.xloc),
              top = y(b.top),
              bottom = y(b.bottom);
            if (
              !valid(l, r, top, bottom) ||
              Math.max(l, r) < 0 ||
              Math.min(l, r) > width
            )
              continue;
            if (color(b.bgcolor)) {
              c.fillStyle = b.bgcolor;
              c.fillRect(l, top, r - l, bottom - top);
            }
            if (color(b.border_color) && b.border_width !== 0) {
              pen(b.border_color, b.border_style, b.border_width);
              c.strokeRect(l, top, r - l, bottom - top);
            }
            const left = Math.max(l, 0),
              right = Math.min(r, width);
            const tx =
              b.text_halign === "left"
                ? left + 3
                : b.text_halign === "right"
                  ? right - 3
                  : (left + right) / 2;
            const ty =
              b.text_valign === "top"
                ? top + 6
                : b.text_valign === "bottom"
                  ? bottom - 6
                  : (top + bottom) / 2;
            if (theme.boxText !== false)
              text(b.text, tx, ty, b.text_color, b.text_halign, b.text_size);
          }
          for (const b of data.lines) {
            let l = x(b.x1, b.xloc),
              r = x(b.x2, b.xloc),
              a = y(b.y1),
              z = y(b.y2);
            if (!valid(l, r, a, z) || !color(b.color)) continue;
            if (r !== l) {
              const slope = (z - a) / (r - l);
              if (["r", "b", "right", "both"].includes(b.extend)) {
                z += (width - r) * slope;
                r = width;
              }
              if (["l", "b", "left", "both"].includes(b.extend)) {
                a -= l * slope;
                l = 0;
              }
            }
            pen(b.color, b.style, b.width);
            c.beginPath();
            c.moveTo(l, a);
            c.lineTo(r, z);
            c.stroke();
          }
          for (const b of data.labels) {
            const l = x(b.x, b.xloc),
              top = y(b.y);
            if (!valid(l, top)) continue;
            const shift = b.style?.endsWith("_up")
              ? 10
              : b.style?.endsWith("_down")
                ? -10
                : 0;
            const right = b.style?.endsWith("_left");
            text(
              b.text,
              l + (right ? 5 : 0),
              top + shift,
              b.textcolor,
              right ? "left" : "center",
              b.size,
            );
          }
          for (const b of data.markers) {
            const l = x(b.index, "bi"),
              top = y(b.price);
            if (valid(l, top) && l > 0 && l < width)
              text(b.below ? "▲" : "▼", l, top + (b.below ? 9 : -9), b.color);
          }
          c.restore();
        },
      );
    },
  };
  const view = { renderer: () => renderer, zOrder: () => "normal" };
  chart.panes()[0].attachPrimitive({
    attached: ({ requestUpdate }) => {
      redraw = requestUpdate;
    },
    paneViews: () => [view],
  });
  return (value) => {
    data = value;
    redraw();
  };
}
