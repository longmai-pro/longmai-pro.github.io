// Both markets share this isolated playhead. Analysis callbacks receive a prefix only.
window.LongMaiStudyReplay = (() => {
  "use strict";

  function installStyles() {
    if (document.getElementById("lm-replay-css")) return;
    const css = document.createElement("style");
    css.id = "lm-replay-css";
    css.textContent = `
    .lm-replay-panel[hidden] {display:none!important}
    .lm-replay-panel {
      grid-column:1/-1; order:95; align-self:stretch; min-width:0; width:100%;
      box-sizing:border-box; padding:7px 12px; background:var(--tv-panel-2);
      color:var(--tv-ink-1); border-top:1px solid var(--tv-border);
      font:500 12px/1.5 Inter,system-ui,sans-serif; font-variant-numeric:tabular-nums;
    }
    .lm-replay-tools,.lm-replay-caption {display:flex;align-items:center;gap:8px;min-width:0}
    .lm-replay-tools input {min-width:46px;flex:1;width:0;margin:0;accent-color:var(--tv-blue);cursor:pointer}
    .lm-replay-tools button {background:var(--tv-panel);color:var(--tv-ink-1);border-radius:6px;
      font:inherit; border:1px solid var(--tv-border);min-height:28px;padding:3px 10px;cursor:pointer;white-space:nowrap}
    .lm-replay-tools button:hover:not(:disabled),.lm-replay-trigger[aria-expanded=true] {background:var(--tv-blue-soft)}
    .lm-replay-tools button:disabled {opacity:.45;cursor:default}
    .lm-replay-tools .lm-replay-forward {background:#285ed0;color:#fff;border-color:transparent}
    .lm-replay-tools .lm-replay-forward:hover:not(:disabled){background:#2251bc}
    .lm-replay-count,.lm-replay-caption time {white-space:nowrap; color:var(--tv-ink-2)}
    .lm-replay-caption {padding-top:4px;flex-wrap:wrap;row-gap:2px;justify-content:space-between}
    .lm-replay-fact {overflow-wrap:anywhere}
    .lm-replay-trigger {white-space:nowrap}
    .lm-replay-panel output {display:block}
    @media(max-width:680px) {
      .lm-replay-panel{padding:5px 9px}
      .lm-replay-tools{gap:5px}
      .lm-replay-tools button{min-height:34px;padding:4px 7px}
      .lm-replay-caption {font-size:11.5px;line-height:1.45}
      .lm-replay-tools input{height:30px}
    }
    @media(max-width:375px) {.lm-replay-tools{gap:4px;font-size:11px}.lm-replay-tools button{padding:4px}}
    `;
    document.head.appendChild(css);
  }

  function create({shell, trigger, formatTime, formatPrice, getBars, onFrame, onExit,
    notify = () => {}, minBars = 21}) {
    installStyles();
    const panel = document.createElement("section");
    panel.className = "lm-replay-panel";
    panel.id = shell.id + "StudyPanel";
    panel.hidden = true;
    panel.setAttribute("aria-label", "逐根回放");
    panel.innerHTML = `
      <div class="lm-replay-tools">
        <button class="lm-replay-back" type="button">上一根</button>
        <button class="lm-replay-forward" type="button">下一根</button>
        <input type="range" step="1" aria-label="回放截止位置">
        <output class="lm-replay-count"></output>
        <button class="lm-replay-exit" type="button" aria-label="退出回放">退出</button>
      </div>
      <div class="lm-replay-caption"><time></time><span class="lm-replay-fact" role="status"></span></div>`;
    (shell.querySelector(".tv-header-stack") || shell).appendChild(panel);
    trigger.setAttribute("aria-controls", panel.id);
    trigger.setAttribute("aria-expanded", "false");
    const range = panel.querySelector("input");
    const count = panel.querySelector("output");
    const timestamp = panel.querySelector("time");
    const fact = panel.querySelector(".lm-replay-fact");
    const back = panel.querySelector(".lm-replay-back");
    const forward = panel.querySelector(".lm-replay-forward");

    let source = null, index = -1, cursor = null, paint = 0;
    const active = () => source !== null;
    const current = () => source?.[index] ?? null;

    function reset() {
      cancelAnimationFrame(paint);
      paint = 0;
      source = null;
      index = -1;
      cursor = null;
      panel.hidden = true;
      shell.classList.remove("lm-replaying");
      trigger.setAttribute("aria-expanded", "false");
      fact.textContent = "";
    }

    function exit() {
      if (!active()) return;
      reset();
      onExit();
    }

    function seek(next, bars) {
      cancelAnimationFrame(paint);
      paint = 0;
      const data = bars ?? source ?? getBars();
      if (!Array.isArray(data) || data.length < minBars) {
        if (data != null) notify("回放需要至少 " + minBars + " 根完整 K 线");
        return false;
      }
      source = data;
      index = Math.min(data.length - 1, Math.max(minBars - 1, Math.trunc(Number(next) || 0)));
      cursor = null;
      panel.hidden = false;
      shell.classList.add("lm-replaying");
      trigger.setAttribute("aria-expanded", "true");
      range.min = minBars;
      range.max = data.length;
      range.value = index + 1;
      count.textContent = (index + 1) + "/" + source.length;
      timestamp.textContent = formatTime(current(), true);
      range.setAttribute("aria-valuetext", timestamp.textContent);
      back.disabled = index <= minBars - 1;
      forward.disabled = index === source.length - 1;
      fact.textContent = "等待分型确认";
      onFrame(source.slice(0, index + 1), {index, total: source.length});
      return true;
    }

    // When inclusion extends the third merged bar, its rawEnd moves. The first
    // distinct right-hand bar, rawStart, is the first close that proved the turn.
    function status(result) {
      if (!active()) return;
      const f = result?.fractals?.at(-1);
      const confirmed = result?.merged?.[f?.mIdx + 1]?.rawStart ?? f?.confirmRaw;
      if (!f || !Number.isInteger(confirmed) || confirmed > index || f.rawIdx >= confirmed) return;
      cursor = {f, confirmed};
      const pivot = source[f.rawIdx], proof = source[confirmed];
      const when = formatTime(pivot, false);
      const at = formatTime(proof, false);
      fact.textContent = (f.type === "top" ? "顶分型 " : "底分型 ") +
        when + " · " + formatPrice(f.price) + "　→　" +
        (confirmed === index ? "本根" : at) + " 确认 · 收 " + formatPrice(proof.c);
    }

    function mark(ctx, xOf, yOf, plotW, H) {
      if (!active() || !cursor) return;
      const {f, confirmed} = cursor;
      const high = f.type === "top";
      const light = shell.classList.contains("tv-light");
      const color = light ? "#224eb1" : "#94c3ff";
      ctx.save();
      ctx.setLineDash([]);
      ctx.lineWidth = 1.4;
      ctx.font = "600 11px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      for (const [idx, price, tag, dir] of [
        [f.rawIdx, f.price, high ? "顶" : "底", high ? -1 : 1],
        [confirmed, source[confirmed].c, "确认", high ? 1 : -1]
      ]) {
        const x = xOf(idx), y = yOf(price);
        if (![x,y].every(Number.isFinite) || x < 0 || x > plotW || y < 0 || y > H) continue;
        const width = Math.ceil(ctx.measureText(tag).width) + 10;
        const tx = Math.min(plotW - width / 2, Math.max(width / 2, x));
        const ty = Math.max(14, Math.min(H - 14, y + dir * 23));
        ctx.fillStyle = ctx.strokeStyle = color;
        ctx.beginPath(); ctx.arc(x,y,3,0,Math.PI*2); ctx.fill();
        ctx.beginPath(); ctx.moveTo(x,y); ctx.lineTo(tx,ty); ctx.stroke();
        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(tx-width/2,ty-9,width,18,4);
        else ctx.rect(tx-width/2,ty-9,width,18);
        ctx.fill();
        ctx.fillStyle = light ? "#fff" : "#102239";
        ctx.fillText(tag, tx, ty);
      }
      ctx.restore();
    }

    trigger.addEventListener("click", () => {
      if (active()) { exit(); return; }
      const data = getBars();
      if (data == null) return;
      const depth = Math.min(30, Math.max(1, Math.round(data.length / 6)));
      seek(data.length - depth - 1, data);
    });
    back.addEventListener("click", () => seek(index - 1));
    forward.addEventListener("click", () => seek(index + 1));
    panel.querySelector(".lm-replay-exit").addEventListener("click", () => {
      exit();
      trigger.focus({preventScroll:true});
    });
    range.addEventListener("input", () => {
      cancelAnimationFrame(paint);
      paint = requestAnimationFrame(() => seek(Number(range.value) - 1));
    });
    return {active, current, seek, reset, exit, status, mark};
  }

  return {create};
})();
