import { resize } from "./resize.js";
import {
  createElement,
  Crosshair,
  MoveUpRight,
  ArrowUpRight,
  Minus,
  MoveHorizontal,
  MoveVertical,
  Plus,
  Square,
  Brush,
  Ellipse,
  Type,
  Ruler,
  Magnet,
  Lock,
  LockOpen,
  Copy,
  Trash2,
  Undo2,
  Redo2,
  Eye,
  EyeOff,
  ChevronRight,
  ChartNoAxesGantt,
  TrendingUp,
  TrendingDown,
  PenLine,
  ListTree,
  Equal,
} from "lucide";
import { names, logicalAt, timeAt, shape } from "./shapes.js";
import { Settings2 } from "lucide";
import { parseWallTime } from "./timezone.js";
const icons = {
  cross: Crosshair,
  trend: MoveUpRight,
  ray: ArrowUpRight,
  extended: MoveHorizontal,
  level: Minus,
  hray: Minus,
  vertical: MoveVertical,
  crossline: Plus,
  channel: Equal,
  fib: ChartNoAxesGantt,
  rect: Square,
  ellipse: Ellipse,
  arrow: ArrowUpRight,
  brush: Brush,
  text: Type,
  measure: Ruler,
  long: TrendingUp,
  short: TrendingDown,
};
const groups = [
  ["线段", ["trend", "ray", "extended", "channel"]],
  ["水平与垂直线", ["level", "hray", "vertical", "crossline"]],
  ["斐波那契", ["fib"]],
  ["几何图形", ["rect", "ellipse", "arrow", "brush"]],
  ["标注", ["text"]],
  ["预测和测量", ["measure", "long", "short"]],
];
const shortcuts = {
  t: "trend",
  h: "level",
  v: "vertical",
  f: "fib",
  j: "hray",
  c: "crossline",
};
const single = ["level", "hray", "vertical", "crossline", "text"];
const $ = (id) => document.getElementById(id);
const icon = (i) =>
  createElement(i, { width: 19, height: 19, "stroke-width": 1.8 });
function button(parent, title, image, action, id) {
  const b = document.createElement("button");
  if (id) b.id = id;
  b.title = title;
  b.ariaLabel = title;
  b.append(icon(image));
  b.onclick = action;
  parent.append(b);
  return b;
}
function div(parent, cls) {
  const el = document.createElement("div");
  el.className = cls;
  parent.append(el);
  return el;
}
export function setupDrawings({
  chart,
  series,
  bars,
  interval,
  stamp,
  key,
  tick,
}) {
  $("cancelNote").onclick = () => $("note").close("cancel");
  const rail = $("rail"),
    menu = $("toolMenu"),
    svg = $("draw"),
    wrap = $("wrap"),
    edit = $("drawEdit"),
    hint = $("drawHint"),
    scale = chart.timeScale();
  let items = [],
    past = [],
    future = [],
    storeKey,
    loadedPeriod,
    mode = "cross",
    selected = -1,
    draft = [],
    preview,
    drag,
    hidden = false,
    locked = false,
    stay = false,
    magnet = false,
    dirty = true,
    signature = "";
  let style = JSON.parse(localStorage.getItem("draw-style") || "null") || {
    color: "#2962df",
    width: 2,
    dash: "none",
  };
  const invalidate = () => {
    dirty = true;
  };
  const current = () => items[selected];
  function load() {
    if (storeKey === key() && loadedPeriod === interval()) return invalidate();
    loadedPeriod = interval();
    if (storeKey !== key()) {
      storeKey = key();
      past = [];
      future = [];
      const saved = localStorage.getItem(storeKey);
      items = saved
        ? JSON.parse(saved)
        : [1, 5, 15, 30, 60, 180, 300, 900, 3600].flatMap((p) =>
            JSON.parse(localStorage.getItem(storeKey + "-" + p) || "[]").map(
              ({ mode, a, b }) => ({
                ...style,
                mode,
                points: mode === "level" ? [a] : [a, b],
              }),
            ),
          );
    }
    choose("cross");
  }
  function persist() {
    try {
      localStorage.setItem(storeKey, JSON.stringify(items));
    } catch {
      alert("本地存储空间不足，当前绘图仅保留在本页。");
    }
    sync();
  }
  function commit(next, index = -1) {
    past.push(items);
    if (past.length > 80) past.shift();
    items = next;
    selected = index;
    future = [];
    persist();
  }
  function history(undo) {
    const from = undo ? past : future,
      to = undo ? future : past;
    if (!from.length) return;
    to.push(items);
    items = from.pop();
    choose("cross");
    persist();
  }
  function update(changes) {
    if (!current()) return;
    commit(
      items.map((it, i) => (i === selected ? { ...it, ...changes } : it)),
      selected,
    );
  }
  function remove() {
    if (current() && !locked && !current().locked)
      commit(items.filter((_, i) => i !== selected));
  }
  function duplicate() {
    if (!current() || locked) return;
    const shift = Math.abs(
      series().coordinateToPrice(0) - series().coordinateToPrice(22),
    );
    commit(
      [
        ...items,
        {
          ...current(),
          locked: false,
          points: current().points.map((p) => ({
            ...p,
            price: p.price - shift,
          })),
        },
      ],
      items.length,
    );
  }
  function popup(b, title, entries) {
    if (menu.matches(":popover-open")) menu.hidePopover();
    menu.replaceChildren();
    const h = document.createElement("h3");
    h.textContent = title;
    menu.append(h);
    for (const [m, label, action, isActive] of entries) {
      const el = button(menu, label, icons[m], () => {
        menu.hidePopover();
        action();
      });
      el.append(label);
      el.classList.toggle("active", isActive);
      const k = Object.keys(shortcuts).find((k) => shortcuts[k] === m);
      if (k) {
        const key = document.createElement("small");
        key.textContent = "Alt + " + k.toUpperCase();
        el.append(key);
      }
    }
    const r = b.getBoundingClientRect();
    menu.style.left = rail.getBoundingClientRect().right + 8 + "px";
    menu.showPopover();
    menu.style.top =
      Math.max(6, Math.min(r.top - 8, innerHeight - menu.offsetHeight - 8)) +
      "px";
  }
  const cross = button(rail, names.cross, Crosshair, () => choose("cross"));
  cross.dataset.tool = "cross";
  const groupButtons = [];
  for (const [title, tools] of groups) {
    const row = div(rail, "toolRow");
    const main = button(row, names[tools[0]], icons[tools[0]], () =>
      choose(main.dataset.tool),
    );
    main.dataset.tool = tools[0];
    groupButtons.push([tools, main]);
    if (tools.length > 1) {
      const open = () =>
        popup(
          main,
          title,
          tools.map((m) => [m, names[m], () => choose(m), mode === m]),
        );
      button(row, title + "工具", ChevronRight, open).className = "expand";
      row.oncontextmenu = (e) => {
        e.preventDefault();
        open();
      };
    }
  }
  rail.append(document.createElement("hr"));
  button(
    rail,
    "磁铁吸附 OHLC · 按住 Ctrl 临时切换",
    Magnet,
    () => {
      magnet = !magnet;
      sync();
    },
    "magnet",
  );
  button(
    rail,
    "保持绘图模式",
    PenLine,
    () => {
      stay = !stay;
      sync();
    },
    "stay",
  );
  button(
    rail,
    "锁定所有绘图",
    Lock,
    () => {
      locked = !locked;
      selected = -1;
      sync();
    },
    "lockAll",
  );
  button(
    rail,
    "隐藏或显示绘图",
    Eye,
    () => {
      hidden = !hidden;
      choose("cross");
    },
    "hide",
  );
  const tree = button(
    rail,
    "对象树",
    ListTree,
    () => {
      if (!items.length) return;
      popup(
        tree,
        "对象树",
        items
          .map((item, i) => [
            item.mode,
            (item.locked ? "🔒 " : "") +
              names[item.mode] +
              " · " +
              (item.text || item.points[0].price.toFixed(2)),
            () => {
              choose("cross");
              hidden = false;
              selected = i;
              sync();
            },
            selected === i,
          ])
          .reverse(),
      );
    },
    "tree",
  );
  rail.append(document.createElement("hr"));
  button(rail, "撤销 · Ctrl + Z", Undo2, () => history(true), "undo");
  button(rail, "重做 · Ctrl + Y", Redo2, () => history(false), "redo");
  button(
    rail,
    "移除未锁定的绘图",
    Trash2,
    () => {
      if (!locked) commit(items.filter((it) => it.locked));
    },
    "clear",
  );
  edit.innerHTML =
    '<b></b><input title="线条颜色" type="color"><select title="线宽"><option>1px</option><option>2px</option><option>3px</option><option>4px</option></select><select title="线型"><option value="none">实线</option><option value="8 5">虚线</option><option value="2 4">点线</option></select>';
  const [color, width, dash] = edit.querySelectorAll("input,select");
  for (const el of [color, width, dash])
    el.onchange = () => {
      style = {
        color: color.value,
        width: parseInt(width.value),
        dash: dash.value,
      };
      localStorage.setItem("draw-style", JSON.stringify(style));
      if (current()) update(style);
      else invalidate();
    };
  const coords = button(edit, "编辑坐标", Settings2, coordinates, "editCoords");
  const rename = button(edit, "编辑文本", Type, () => note(), "rename");
  rename.append("文字");
  const clone = button(edit, "复制绘图 · Ctrl + D", Copy, duplicate, "clone");
  const lock = button(
    edit,
    "锁定或解锁",
    LockOpen,
    () => update({ locked: !current().locked }),
    "lockOne",
  );
  const trash = button(edit, "删除 · Delete", Trash2, remove, "deleteOne");
  function choose(next) {
    menu.hidePopover();
    selected = -1;
    draft = [];
    drag = preview = null;
    mode = next;
    if (next !== "cross") hidden = false;
    for (const [tools, b] of groupButtons)
      if (tools.includes(next)) {
        b.title = names[next];
        b.ariaLabel = b.title;
        b.dataset.tool = next;
        b.replaceChildren(icon(icons[next]));
      }
    chart.clearCrosshairPosition();
    sync();
  }
  function sync() {
    invalidate();
    const item = current(),
      s = item || style;
    rail
      .querySelectorAll("[data-tool]")
      .forEach((b) => b.classList.toggle("active", b.dataset.tool === mode));
    for (const [id, v] of Object.entries({
      magnet,
      stay,
      lockAll: locked,
      hide: hidden,
    }))
      $(id).classList.toggle("active", v);
    $("hide").replaceChildren(icon(hidden ? EyeOff : Eye));
    $("undo").disabled = !past.length;
    $("redo").disabled = !future.length;
    tree.disabled = !items.length;
    $("clear").disabled = locked || !items.some((it) => !it.locked);
    svg.classList.toggle("drawing", mode !== "cross");
    svg.classList.toggle("frozen", locked && mode === "cross");
    edit.hidden = !item && mode === "cross";
    edit.firstElementChild.textContent = names[item?.mode || mode];
    color.value = s.color;
    width.value = s.width + "px";
    dash.value = s.dash;
    for (const el of [color, width, dash, trash, rename])
      el.disabled = !!item && (item.locked || locked);
    lock.disabled = clone.disabled = locked;
    width.hidden = dash.hidden = (item?.mode || mode) === "text";
    rename.hidden = !item;
    rename.title = item?.text ? "编辑文本" : "添加文本";
    rename.ariaLabel = rename.title;
    coords.hidden = !item || item.mode === "brush";
    coords.disabled = !!item?.locked || locked;
    clone.hidden = lock.hidden = trash.hidden = !item;
    lock.replaceChildren(icon(item?.locked ? Lock : LockOpen));
    hint.hidden = mode === "cross";
    hint.textContent =
      (mode === "brush"
        ? "按住拖动画笔"
        : single.includes(mode)
          ? "点击放置"
          : draft.length === 0
            ? "点击起点"
            : draft.length === 1
              ? "点击终点"
              : mode === "channel"
                ? "点击确定通道宽度"
                : "点击确定止损") + " · Esc 退出";
  }
  function screen(p) {
    const index = logicalAt(bars(), p.time, interval());
    return {
      index,
      x: scale.logicalToCoordinate(index),
      y: series().priceToCoordinate(p.price),
    };
  }
  function point(e, free = false) {
    const r = svg.getBoundingClientRect();
    const x = e.clientX - r.left,
      y = e.clientY - r.top;
    let index = scale.coordinateToLogical(x),
      price = series().coordinateToPrice(y);
    if (index == null || price == null) return;
    if (!free) index = Math.round(index);
    const bar = bars()[index];
    if (bar && !free && magnet !== e.ctrlKey) {
      const values = [bar.open, bar.high, bar.low, bar.close];
      price = values.reduce((a, b) =>
        Math.abs(a - price) < Math.abs(b - price) ? a : b,
      );
    } else if (!free) price = Math.round(price / tick()) * tick();
    if (
      e.shiftKey &&
      draft.length === 1 &&
      ["trend", "ray", "extended", "arrow"].includes(mode)
    ) {
      const a = screen(draft[0]),
        angle = Math.round((Math.atan2(y - a.y, x - a.x) * 4) / Math.PI);
      if (angle % 4 === 0) price = draft[0].price;
      else if (angle % 2 === 0) index = a.index;
      else
        price = series().coordinateToPrice(
          a.y +
            (scale.logicalToCoordinate(index) - a.x) *
              Math.tan((angle * Math.PI) / 4),
        );
    }
    return { time: timeAt(bars(), index, interval()), price };
  }
  function normalize(m, points) {
    if (["long", "short"].includes(m) && points.length > 1) {
      const [a, b, d] = points,
        dir = m === "long" ? 1 : -1;
      const gain = Math.max(tick(), dir * (b.price - a.price));
      return [
        a,
        { ...b, price: a.price + dir * gain },
        {
          time: b.time,
          price:
            a.price -
            dir * Math.max(tick(), d ? dir * (a.price - d.price) : gain / 2),
        },
      ];
    }
    return points;
  }
  function finish(points, annotation = {}) {
    const item = {
      ...style,
      mode,
      points: normalize(mode, points),
      ...annotation,
    };
    choose(stay ? mode : "cross");
    commit([...items, item], stay ? -1 : items.length);
  }
  function coordinates() {
    const item = current();
    if (!item || item.locked || locked || item.mode === "brush") return;
    const modal = $("coords"),
      fields = $("fields"),
      error = $("coordError");
    const position = ["long", "short"].includes(item.mode);
    modal.querySelector("p").textContent =
      names[item.mode] +
      " · " +
      (interval() >= 86400 ? "交易日历日期（UTC）" : $("zoneButton").title);
    fields.replaceChildren();
    error.textContent = "";
    const inputs = item.points.map((p, i) => {
      const label = document.createElement("label");
      label.textContent = position
        ? ["入场", "目标", "止损"][i]
        : "点 " + (i + 1);
      const time = document.createElement("input"),
        price = document.createElement("input");
      time.type = "datetime-local";
      time.step = "1";
      time.value = stamp(p.time).replace(" ", "T");
      price.type = "number";
      price.step = "any";
      price.value = +p.price.toFixed(6);
      time.ariaLabel = "时间 " + (i + 1);
      price.ariaLabel = "价格 " + (i + 1);
      time.required = price.required = true;
      if (item.mode !== "level" && !(position && i === 2)) label.append(time);
      if (item.mode !== "vertical") label.append(price);
      fields.append(label);
      return { time, price };
    });
    $("cancelCoords").onclick = () => modal.close();
    modal.querySelector("form").onsubmit = (e) => {
      e.preventDefault();
      const points = inputs.map(({ time, price }, i) => ({
        time: parseWallTime(time.value, stamp, item.points[i].time),
        price: price.valueAsNumber,
      }));
      if (points.some((p) => p.time === null)) {
        error.textContent = "此时区不存在该时间，请检查夏令时切换。";
        return;
      }
      if (position) {
        const [entry, target, stop] = points,
          dir = item.mode === "long" ? 1 : -1;
        if (
          dir * (target.price - entry.price) < tick() - 1e-8 ||
          dir * (entry.price - stop.price) < tick() - 1e-8
        ) {
          error.textContent = "请核对目标和止损方向，与入场价至少相差一跳。";
          return;
        }
        stop.time = target.time;
      }
      if (current() === item) update({ points });
      modal.close();
    };
    modal.showModal();
  }
  function note(p) {
    const item = p ? null : current(),
      m = item?.mode || mode;
    if (!p && (!item || item.locked || locked)) return;
    const modal = $("note"),
      input = $("noteText"),
      standalone = m === "text";
    modal.returnValue = "";
    modal.querySelector("h2").textContent = standalone
      ? "文本标注"
      : names[m] + " · 文本";
    input.value = item?.text || "";
    input.required = standalone;
    input.placeholder = standalone
      ? "输入文字，Shift + Enter 换行"
      : "Shift + Enter 换行，清空可移除文字";
    $("noteSize").value = item?.fontSize || 14;
    $("noteColor").value = item?.textColor || item?.color || style.color;
    $("noteBold").checked = !!item?.bold;
    $("noteAlign").value = item?.align || (standalone ? "start" : "middle");
    $("notePos").value =
      item?.position ||
      (standalone || ["rect", "ellipse", "brush"].includes(m)
        ? "middle"
        : "above");
    input.onkeydown = (e) => {
      if (e.key === "Enter" && !e.shiftKey && !e.isComposing) {
        e.preventDefault();
        modal.querySelector(".primary").click();
      }
    };
    input.oninput = () => input.setCustomValidity("");
    modal.querySelector("form").onsubmit = (e) => {
      if (standalone && !input.value.trim()) {
        e.preventDefault();
        input.setCustomValidity("请输入文字");
        input.reportValidity();
      }
    };
    input.setCustomValidity("");
    modal.onclose = () => {
      if (modal.returnValue !== "save") {
        if (p) choose("cross");
        return;
      }
      const annotation = {
        text: input.value.trim(),
        fontSize: Number($("noteSize").value),
        bold: $("noteBold").checked,
        align: $("noteAlign").value,
        position: $("notePos").value,
      };
      if (standalone) annotation.color = $("noteColor").value;
      else annotation.textColor = $("noteColor").value;
      if (p && mode === "text") finish([p], annotation);
      else if (item && item === current()) update(annotation);
    };
    modal.showModal();
    input.focus();
  }
  svg.onpointerdown = (e) => {
    if (e.button !== 0 || !bars().length) return;
    const p = point(e, mode === "brush");
    if (!p) return;
    e.preventDefault();
    if (mode === "cross") {
      const group = e.target.closest("[data-index]");
      if (!group || locked) return;
      selected = +group.dataset.index;
      sync();
      if (current().locked) return;
      drag = {
        start: p,
        handle: e.target.dataset.handle,
        original: current(),
        x: e.clientX,
        y: e.clientY,
      };
      svg.setPointerCapture(e.pointerId);
      return;
    }
    if (mode === "text") return note(p);
    if (mode === "brush") {
      draft = [p];
      svg.setPointerCapture(e.pointerId);
      return;
    }
    if (single.includes(mode)) return finish([p]);
    draft.push(p);
    if (draft.length === (["channel", "long", "short"].includes(mode) ? 3 : 2))
      finish(draft);
    else sync();
  };
  svg.onpointermove = (e) => {
    if (!bars().length || (!drag && mode === "cross")) return;
    const p = point(e, mode === "brush");
    if (!p) return;
    if (drag) {
      if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 3) return;
      const { handle, original, start } = drag;
      const offset = screen(p).index - screen(start).index;
      const moved =
        handle != null
          ? resize(original.points, handle, p, bars(), interval())
          : original.points.map((a) => ({
              time: timeAt(bars(), screen(a).index + offset, interval()),
              price: a.price + p.price - start.price,
            }));
      drag.next = { ...original, points: normalize(original.mode, moved) };
    } else {
      if (mode === "brush" && draft.length) {
        const a = screen(draft.at(-1)),
          b = screen(p);
        if (Math.hypot(a.x - b.x, a.y - b.y) > 3) draft.push(p);
      }
      preview = p;
      chart.setCrosshairPosition(p.price, p.time, series());
    }
    invalidate();
  };
  svg.onpointerup = () => {
    if (drag?.next) update(drag.next);
    drag = null;
    if (mode === "brush" && draft.length > 1) finish(draft);
    else if (mode === "brush") draft = [];
    invalidate();
  };
  svg.onpointercancel = () => {
    drag = null;
    draft = [];
    sync();
  };
  svg.onpointerleave = () => {
    if (mode !== "cross") {
      chart.clearCrosshairPosition();
      preview = null;
      invalidate();
    }
  };
  svg.oncontextmenu = (e) => {
    e.preventDefault();
    choose("cross");
  };
  svg.ondblclick = () => {
    if (current()) note();
  };
  wrap.addEventListener(
    "pointerdown",
    (e) => {
      if (
        mode === "cross" &&
        selected >= 0 &&
        !edit.contains(e.target) &&
        !svg.contains(e.target)
      ) {
        selected = -1;
        sync();
      }
    },
    true,
  );
  document.addEventListener("keydown", (e) => {
    if (
      e.target.matches("input,select,textarea") ||
      document.querySelector("dialog[open]")
    )
      return;
    const k = e.key.toLowerCase();
    if (k === "escape") choose("cross");
    else if (e.altKey && k === "r") $("fit").click();
    else if (e.altKey && shortcuts[k]) choose(shortcuts[k]);
    else if ((e.ctrlKey || e.metaKey) && ["y", "z"].includes(k))
      history(k === "z" && !e.shiftKey);
    else if ((e.ctrlKey || e.metaKey) && k === "d" && current()) duplicate();
    else if ((k === "delete" || k === "backspace") && current()) remove();
    else return;
    e.preventDefault();
  });
  function render() {
    const { width: w, height: h } = chart.paneSize(0);
    svg.style.width = w + "px";
    svg.style.height = h + "px";
    if (hidden || !bars().length || !w || !h) {
      svg.replaceChildren();
      return;
    }
    const all = items.slice();
    if (drag?.next) all[selected] = drag.next;
    if (draft.length && preview) {
      const pts = mode === "brush" ? draft : [...draft, preview];
      all.push({ ...style, mode, points: normalize(mode, pts) });
    }
    svg.innerHTML = all
      .map((item, i) => {
        const points = item.points.map(screen);
        if (points.some((p) => p.x == null || p.y == null)) return "";
        const content = shape(item, points, {
          tick: tick(),
          w,
          h,
          stamp,
          selected: !locked && (selected === i || i === items.length),
        });
        return (
          '<g data-index="' +
          i +
          '" class="' +
          (item.locked
            ? "locked"
            : selected === i || i === items.length
              ? "selected-shape"
              : "") +
          '">' +
          content +
          "</g>"
        );
      })
      .join("");
    const active = svg.querySelector(".selected-shape");
    if (active && active.nextSibling) svg.append(active);
  }
  // Only rebuild the overlay when the chart transform or a drawing changed.
  function frame() {
    if (items.length || mode !== "cross") {
      const s = series(),
        { width, height } = chart.paneSize(0);
      const next = [
        width,
        height,
        scale.logicalToCoordinate(0),
        scale.logicalToCoordinate(100),
        s.coordinateToPrice(0),
        s.coordinateToPrice(100),
      ].join(":");
      if (next !== signature) {
        signature = next;
        dirty = true;
      }
    }
    if (dirty) {
      dirty = false;
      render();
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  return { load, invalidate };
}
