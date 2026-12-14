import "./ict.css";
import { ranges, sessions } from "./ict-model.js";
const $ = (id) => document.getElementById(id);
export function settings(m, current, apply) {
  const dialog = $("ictDialog"),
    form = $("ictForm"),
    tabs = [...$("ictTabs").children],
    body = $("ictBody"),
    hint = $("ictHint"),
    preset = $("ictPreset");
  const row = (...parts) => '<div class="ir">' + parts.join("") + "</div>";
  const group = (title) => '<div class="ig">' + title + "</div>";
  const item = (k, label) => {
    const name = ' name="' + k + '" aria-label="' + label + '"';
    switch (m.fields[k]) {
      case "bool":
        return (
          '<label><input type="checkbox"' + name + ">" + label + "</label>"
        );
      case "color":
        return (
          '<button class="swatch" type="button" data-key="' +
          k +
          '" title="' +
          label +
          '" aria-label="' +
          label +
          '"></button>'
        );
      case "string":
        return (
          "<label>" +
          label +
          "<select" +
          name +
          ">" +
          m.options[k].map((x) => "<option>" + x + "</option>").join("") +
          "</select></label>"
        );
      case "session":
        return ["开始", "结束"]
          .map(
            (text, i) =>
              '<input type="time" required name="' +
              k +
              i +
              '" aria-label="' +
              label +
              text +
              '">',
          )
          .join("–");
      default: {
        const [min, max, step = 1] = m.bounds[k];
        return (
          "<label>" +
          label +
          '<input required type="number"' +
          name +
          ' min="' +
          min +
          '" max="' +
          max +
          '" step="' +
          step +
          '"></label>'
        );
      }
    }
  };
  const palette = (k, label) => "<span>" + label + "</span>" + item(k, label);
  const panel = (...rows) => "<section>" + rows.join("") + "</section>";
  body.innerHTML =
    panel(
      row(item("i_mode", "显示模式 · Mode")),
      group("市场结构 · MARKET STRUCTURES"),
      row(item("showMS", "显示市场结构"), item("len", "长度")),
      ...["MSS", "BOS"].map((k) =>
        row(
          item("i" + k, k + (k === "MSS" ? " 结构转变" : " 结构突破")),
          palette("c" + k + "bl", "看涨"),
          palette("c" + k + "br", "看跌"),
        ),
      ),
      group("位移与成交量失衡 · DISPLACEMENT / VI"),
      row(item("sDispl", "显示位移标记")),
      row(
        item("sVimbl", "成交量失衡 VI"),
        item("cVimbl", "失衡颜色"),
        item("visVim", "显示数量"),
      ),
      group("订单块 · ORDER BLOCKS"),
      row(item("showOB", "显示订单块"), item("length", "回看长度")),
      row(item("showBull", "看涨 OB 数量"), item("showBear", "看跌 OB 数量")),
      row(item("useBody", "使用 K 线实体")),
      row(item("showLabels", "显示历史极性变化")),
      row(palette("bullCss", "看涨 OB"), palette("bullBrkCss", "突破")),
      row(palette("bearCss", "看跌 OB"), palette("bearBrkCss", "突破")),
      group("流动性 · LIQUIDITY"),
      row(item("showLq", "显示流动性")),
      row(item("a", "边距 · Margin"), item("visLiq", "单向区域数")),
      row(palette("cLIQ_B", "买方流动性"), palette("cLIQ_S", "卖方流动性")),
      group("公允价值缺口 · FAIR VALUE GAPS"),
      row(item("shwFVG", "显示 FVG")),
      row(item("i_BPR", "平衡价格区 · BPR")),
      row(item("i_FVG", "缺口类型"), item("visBxs", "单向显示数量")),
      row(palette("cFVGbl", "看涨 FVG"), palette("cFVGblBR", "突破")),
      row(palette("cFVGbr", "看跌 FVG"), palette("cFVGbrBR", "突破")),
      group("开盘缺口 · NWOG / NDOG"),
      ...["NWOG", "NDOG"].map((k) =>
        row(
          item("i" + k, k + (k === "NWOG" ? " 周缺口" : " 日缺口")),
          item("c" + k + "1", k + " 颜色 1"),
          item("c" + k + "2", k + " 颜色 2"),
          item("max" + k, "最多显示"),
        ),
      ),
      group("斐波那契 · FIBONACCI"),
      row(item("iFib", "最近两组之间")),
      row(item("iExt", "延伸线段")),
      group("交易时段 · KILLZONES"),
      row(item("showKZ", "显示 Killzones")),
      ...sessions.map(([k, flag, c, label]) =>
        row(item(flag, label), item(c, label + "底色"), item(k, label)),
      ),
      "<p>时间分别使用纽约、伦敦和东京当地时间，自动适应夏令时。结束早于开始时跨午夜，起止相同表示全天。</p>",
    ) +
    panel(
      group("图形显示"),
      ...Object.entries({
        lines: "线段",
        boxes: "区域与边框",
        boxText: "区域文字",
        labels: "文字标签",
        markers: "位移箭头",
        shading: "交易时段底色",
      }).map(([k, v]) => row(item(k, v))),
      group("外观"),
      row(item("stroke", "线宽倍数")),
      row(item("font", "文字大小 · px")),
      row(item("opacity", "整体不透明度 · %")),
      row(item("contrast", "白底增强对比度")),
      "<p>各类图形的颜色和不透明度可在「输入」中点击色块调整。关闭增强对比度可保留原始亮色。</p>",
    ) +
    panel(
      group("显示指标的图表周期"),
      ...ranges.map(([k, label]) =>
        row(item(k, label), item(k + "Min", "从"), item(k + "Max", "至")),
      ),
      "<p>按当前图表周期筛选。季线对应 3 个月，年线对应 12 个月。</p>",
    );
  const panels = [...body.children];
  function tab(i) {
    panels.forEach((el, j) => {
      el.hidden = i !== j;
      tabs[j].classList.toggle("selected", i === j);
    });
    body.scrollTop = 0;
  }
  tabs.forEach((el, i) => (el.onclick = () => tab(i)));
  const field = (k) => form.elements.namedItem(k);
  let draft;
  const chips = [...body.querySelectorAll(".swatch")];
  function colorize(el) {
    const k = el.dataset.key;
    el.style.setProperty("--chip", draft[k]);
    el.style.setProperty("--alpha", draft[k + "Alpha"] / 100);
    el.title =
      el.ariaLabel + " · " + draft[k] + " · " + draft[k + "Alpha"] + "%";
  }
  function populate(p) {
    draft = { ...p };
    hint.textContent = "";
    for (const [k, type] of Object.entries(m.fields)) {
      const el = field(k);
      if (type === "color") continue;
      if (type === "bool") el.checked = p[k];
      else if (type === "session")
        p[k]
          .split("-")
          .forEach(
            (v, i) => (field(k + i).value = v.slice(0, 2) + ":" + v.slice(2)),
          );
      else el.value = p[k];
    }
    chips.forEach(colorize);
  }
  function read() {
    for (const el of form.querySelectorAll("input")) el.setCustomValidity("");
    for (const [k] of ranges)
      if (field(k + "Min").valueAsNumber > field(k + "Max").valueAsNumber)
        field(k + "Max").setCustomValidity("结束周期不能小于起始周期");
    const bad = form.querySelector("input:invalid");
    if (bad) {
      tab(panels.indexOf(bad.closest("section")));
      bad.reportValidity();
      return;
    }
    for (const [k, type] of Object.entries(m.fields)) {
      const el = field(k);
      if (type === "color") continue;
      draft[k] =
        type === "bool"
          ? el.checked
          : type === "session"
            ? [0, 1].map((i) => field(k + i).value.replace(":", "")).join("-")
            : type === "string"
              ? el.value
              : el.valueAsNumber;
    }
    return m.normalize(draft);
  }
  function open() {
    populate(current());
    tab(0);
    preset.options[3].disabled = !localStorage.getItem("ict-preset");
    $("ictApply").textContent = $("ictEnabled").checked ? "确认" : "确认并启用";
    dialog.showModal();
  }
  $("ictSettings").onclick = $("ictState").onclick = open;
  $("ictClose").onclick = $("ictCancel").onclick = () => dialog.close();
  form.onsubmit = (e) => {
    e.preventDefault();
    const p = read();
    if (!p) return;
    dialog.close();
    $("options").close();
    apply(p);
  };
  preset.onchange = () => {
    const cmd = preset.value;
    preset.value = "";
    if (cmd === "reset") populate(m.defaults);
    if (cmd === "reference") {
      const p = read();
      if (!p) return;
      populate({
        ...p,
        shwFVG: true,
        i_BPR: false,
        i_FVG: "FVG",
        visBxs: 4,
        iNWOG: true,
        maxNWOG: 3,
        iNDOG: true,
        maxNDOG: 1,
        iFib: "NONE",
        iExt: false,
        showKZ: true,
        showNy: true,
        showLdno: true,
        showLdnc: true,
        showAsia: true,
        ny: "0830-1200",
        ldn_open: "0700-1200",
        ldn_close: "1700-1900",
        asian: "0700-1600",
      });
      tab(0);
      body.scrollTop = body.scrollHeight;
    }
    if (cmd === "load")
      populate(m.normalize(JSON.parse(localStorage.getItem("ict-preset"))));
    if (cmd === "save") {
      const p = read();
      if (!p) return;
      localStorage.setItem("ict-preset", JSON.stringify(p));
      preset.options[3].disabled = false;
      hint.textContent = "已保存";
    }
  };
  const picker = $("ictColor"),
    rgb = $("ictRGB"),
    alpha = $("ictAlpha");
  let selected;
  for (const v of "ffffff b2b5be 787b86 363a45 131722 000000 f23645 ff9800 ffeb3b 4caf50 089981 00bcd4 2962ff 673ab7 9c27b0 e91e63 ff5252 00e676 00e6a1 1ce4fa 808000 3e89fa ff5d00 ff0000".split(
    " ",
  )) {
    const b = document.createElement("button");
    b.style.backgroundColor = b.title = "#" + v;
    b.ariaLabel = b.title;
    b.onclick = () => (rgb.value = "#" + v);
    $("ictPalette").append(b);
  }
  alpha.oninput = () => ($("ictPercent").value = alpha.value + "%");
  for (const chip of chips)
    chip.onclick = () => {
      selected = chip;
      const key = chip.dataset.key;
      picker.querySelector("span").textContent = chip.ariaLabel;
      rgb.value = draft[key];
      alpha.value = draft[key + "Alpha"];
      alpha.oninput();
      picker.showModal();
    };
  picker.querySelector("button").onclick = () => picker.close();
  $("ictColorOK").onclick = () => {
    draft[selected.dataset.key] = rgb.value;
    draft[selected.dataset.key + "Alpha"] = alpha.valueAsNumber;
    colorize(selected);
    picker.close();
  };
}
