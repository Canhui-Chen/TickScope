const $ = (id) => document.getElementById(id);
export function setupReplay({
  chart,
  getRows,
  display,
  advance,
  restore,
  format,
  dateOf,
  groupDates,
  lastDate,
}) {
  const panel = $("transport"),
    pick = $("pickBar"),
    progress = $("progress"),
    play = $("playBars");
  let snapshot = null,
    count = 0,
    timer = null,
    target = 0;
  function render() {
    const active = !!snapshot;
    document.body.classList.toggle("replaying", active);
    $("replay").classList.toggle("active", active);
    panel.hidden = !active;
    for (const id of ["instrument", "feed", "settings", "side", "latest"])
      $(id).disabled = active;
    $("periods").inert = active;
    $("periods").title = active ? "退出回放后可切换周期" : "";
    if (!active) return;
    const picking = !pick.hidden;
    $("chooseBar").classList.toggle("active", picking);
    progress.max = snapshot.length;
    progress.value = count;
    const date = $("replayDate");
    date.min = dateOf(snapshot[0].time);
    date.max = lastDate() || dateOf(snapshot.at(-1).time);
    date.value = dateOf(snapshot[count - 1].time);
    $("backBar").disabled = count <= 1;
    $("nextBar").disabled = count === snapshot.length;
    play.classList.toggle("playing", !!timer);
    $("replayTime").textContent = picking
      ? "点击图上的 K 线选起点"
      : format(snapshot[count - 1].time);
    $("barCount").textContent =
      (count === snapshot.length ? "已到末尾 · " : "") +
      count +
      " / " +
      snapshot.length;
  }
  function pause() {
    clearInterval(timer);
    timer = null;
    play.classList.remove("playing");
  }
  function seek(n) {
    if (!snapshot) return;
    const next = Math.min(snapshot.length, Math.max(1, n));
    const picking = !pick.hidden;
    pick.hidden = true;
    if (next === snapshot.length) pause();
    if (picking) display(snapshot.slice(0, next));
    else if (next === count + 1) advance({ ...snapshot[count] });
    else if (next !== count) display(snapshot.slice(0, next));
    count = next;
    render();
  }
  function step(delta) {
    pause();
    seek(count + delta);
  }
  function toggle() {
    if (timer) {
      pause();
      render();
      return;
    }
    if (!pick.hidden) seek(count);
    if (count === snapshot.length) seek(1);
    pick.hidden = true;
    timer = setInterval(() => seek(count + 1), 1000 / Number($("speed").value));
    render();
  }
  function exit() {
    pause();
    snapshot = null;
    pick.hidden = true;
    render();
    restore();
  }
  $("replay").onclick = () => {
    if (snapshot) return exit();
    if (getRows().length < 2) return;
    snapshot = getRows().map((b) => ({ ...b }));
    const start = Math.max(
      1,
      snapshot.length - Math.min(100, Math.ceil(snapshot.length * 0.25)),
    );
    // Reset all series before showing the first replay frame.
    count = -1;
    seek(start);
  };
  $("exitReplay").onclick = exit;
  $("backBar").onclick = () => step(-1);
  $("nextBar").onclick = () => step(1);
  play.onclick = toggle;
  $("speed").onchange = () => {
    if (timer) {
      pause();
      toggle();
    }
  };
  progress.oninput = () => {
    pause();
    seek(+progress.value);
  };
  $("replayDate").onchange = (e) => {
    if (!e.target.value || !e.target.validity.valid) return;
    pause();
    const day = e.target.value;
    let lo = 0,
      hi = snapshot.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (dateOf(snapshot[mid].time) < day) lo = mid + 1;
      else hi = mid;
    }
    // Calendar bars use the opening date of the containing period.
    const after = lo < snapshot.length && dateOf(snapshot[lo].time) > day;
    seek(after && lo && groupDates() ? lo : lo + 1);
  };
  $("chooseBar").onclick = () => {
    pause();
    if (!pick.hidden) {
      pick.hidden = true;
      display(snapshot.slice(0, count));
      render();
      return;
    }
    // Start selection deliberately shows the entire frozen chart.
    display(snapshot.slice());
    pick.hidden = false;
    pick.firstElementChild.hidden = true;
    render();
  };
  function locate(e) {
    const rect = pick.getBoundingClientRect();
    const index = chart.timeScale().coordinateToLogical(e.clientX - rect.left);
    target = Math.max(0, Math.min(snapshot.length - 1, Math.round(index)));
    const line = pick.firstElementChild;
    line.hidden = false;
    line.style.left = chart.timeScale().logicalToCoordinate(target) + "px";
    line.textContent = format(snapshot[target].time);
  }
  pick.onpointermove = locate;
  pick.onclick = (e) => {
    locate(e);
    seek(target + 1);
  };
  document.addEventListener("keydown", (e) => {
    if (
      !snapshot ||
      e.target.matches("input,textarea,select") ||
      document.querySelector("dialog[open]")
    )
      return;
    if (e.key === "Escape" && !pick.hidden) $("chooseBar").click();
    else if (e.code === "Space") toggle();
    else if (e.key === "ArrowLeft") step(-1);
    else if (e.key === "ArrowRight") step(1);
    else return;
    e.preventDefault();
  });
  return {
    get active() {
      return !!snapshot;
    },
    render,
  };
}
