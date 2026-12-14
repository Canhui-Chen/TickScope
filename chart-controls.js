import { createElement, Eye, EyeOff } from "lucide";

export function switcher(parent, key, label, initial, change) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "indicator-eye";
  button.dataset.indicator = key;
  function show(on) {
    button.setAttribute("aria-pressed", String(on));
    button.title = (on ? "隐藏" : "显示") + label;
    button.setAttribute("aria-label", button.title);
    button.replaceChildren(createElement(on ? Eye : EyeOff));
    parent.classList.toggle("muted-indicator", !on);
  }
  show(initial);
  button.onclick = () => change(button.getAttribute("aria-pressed") !== "true");
  parent.prepend(button);
  return show;
}

export function axisWheel(chart, element) {
  element.addEventListener(
    "wheel",
    (e) => {
      if (!e.deltaY || e.ctrlKey || e.metaKey) return;
      const right = element.getBoundingClientRect().right;
      for (const pane of chart.panes()) {
        const rect = pane.getHTMLElement()?.getBoundingClientRect();
        if (!rect || e.clientY < rect.top || e.clientY >= rect.bottom) continue;
        const scale = pane.priceScale("right");
        if (e.clientX < right - scale.width()) return;
        // Intercept before the library handles the same wheel event as time zoom.
        e.preventDefault();
        e.stopImmediatePropagation();
        const range = scale.getVisibleRange();
        if (!range) return;
        const series = pane
          .getSeries()
          .find(
            (s) =>
              s.options().visible &&
              (s.options().priceScaleId ?? "right") === "right",
          );
        const anchor =
          series?.coordinateToPrice(e.clientY - rect.top) ??
          (range.from + range.to) / 2;
        const delta =
          e.deltaY * (e.deltaMode === 1 ? 32 : e.deltaMode === 2 ? 120 : 1);
        const factor = Math.exp(
          Math.max(-0.45, Math.min(0.45, delta * 0.0016)),
        );
        const from = anchor + (range.from - anchor) * factor,
          to = anchor + (range.to - anchor) * factor;
        const size = to - from;
        if (!Number.isFinite(size) || size < 1e-8 || size > 1e12) return;
        scale.setVisibleRange({ from, to });
        return;
      }
    },
    { capture: true, passive: false },
  );
}
