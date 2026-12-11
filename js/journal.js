/* LongMai — independent local plans, linked to the existing A-share candidate list. */
(() => {
  "use strict";
  const host = document.getElementById("panel-p02");
  const nav = document.getElementById("p02SubNav");
  const grid = document.getElementById("tomorrowPlanGrid");
  if (!host || !nav || !grid || window.LongMaiJournal) return;

  const key = "longmai.personal.journal.v1";
  const statuses = ["待复盘", "按计划执行", "条件未到", "主动放弃", "偏离计划", "错过机会"];
  const errors = ["追高", "过早抄底", "忽略大周期", "犹豫错过", "提前离场", "未按计划止损", "仓位失控"];
  const fields = ["market", "date", "ticker", "thesis", "catalyst", "published", "trigger", "invalid", "outcome", "review"];
  const q = (node, selector) => node.querySelector(selector);
  const make = (tag, cls, text) => {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text != null) node.textContent = text;
    return node;
  };
  function button(cls, name, fn) {
    const b = make("button", cls, name);
    b.type = "button";
    b.addEventListener("click", fn);
    return b;
  }
  function isoDay(market) {
    return new Intl.DateTimeFormat("sv-SE", {
      year: "numeric", month: "2-digit", day: "2-digit",
      timeZone: market === "US" ? "America/New_York" : "Asia/Shanghai"
    }).format(new Date());
  }
  const day = value => String(value || "").replace(/^(\d{4})(\d{2})(\d{2})$/, "$1-$2-$3");
  const validDay = date => /^\d{4}-\d{2}-\d{2}$/.test(date) && Number.isFinite(Date.parse(date)) &&
    new Date(date).toISOString().slice(0,10) === date;
  function nextSession(date) {
    // Only dated index bars establish a trading session. Never silently call
    // the next weekday a verified session when the calendar is incomplete.
    const source = day(date);
    if (!validDay(source)) return {};
    const bars = window.LM?.ST?.sseBars || [];
    const sourceIndex = bars.findIndex(b => day(b.ymd) === source);
    const next = sourceIndex >= 0 && day(bars[sourceIndex+1]?.ymd);
    if (next && validDay(next) && next > source) return {date:next, note:"按上证日线带入下一交易日，可修改。"};
    const guess = new Date(source);
    do guess.setUTCDate(guess.getUTCDate()+1); while ([0,6].includes(guess.getUTCDay()));
    return {date:guess.toISOString().slice(0,10), note:"暂按下一工作日填写，遇休市请调整交易日。"};
  }
  const marketName = value => value === "US" ? "美股" : "A 股";
  const recordID = () => crypto.randomUUID?.() || Date.now() + "-" + Math.random().toString(36).slice(2);

  // Keep UI drafts outside all rerendered market-data containers.
  const list = make("section", "lmj lmj-list");
  list.id = "lmj-list";
  list.hidden = true;
  list.setAttribute("aria-label","交易日志");
  host.append(list);
  const journalTab = make("button", "sub-seg-btn", "交易日志");
  journalTab.type = "button";
  journalTab.dataset.p02Sub = "journal";
  journalTab.setAttribute("aria-controls", list.id);
  nav.append(journalTab);
  const newTabCount = make("span", "lmj-count");
  journalTab.append(newTabCount);

  list.innerHTML = `
    <div class="lmj-head">
      <div class="lmj-summary" aria-live="polite"></div>
      <div class="lmj-actions">
        <button type="button" data-export>导出全部 CSV</button>
        <button type="button" class="lmj-main" data-new>＋ 新建预案</button>
      </div>
    </div>
    <div class="lmj-freq" hidden></div>
    <div class="lmj-filters">
      <select aria-label="筛选市场" data-market><option value="">全部市场</option><option value="A">A 股</option><option value="US">美股</option></select>
      <select aria-label="筛选状态" data-status><option value="">全部进度</option><option value="pending">待复盘</option><option value="done">已复盘</option></select>
      <input type="search" aria-label="搜索代码、标签或内容" placeholder="搜索代码、标签或内容" data-search>
    </div>
    <div class="lmj-items"></div>
    <div class="lmj-foot"><span>日志仅存于本机浏览器，清除数据前请先导出。</span><button type="button" data-methods>方法库</button></div>`;
  const notice = make("div", "lmj-notice");
  notice.setAttribute("role", "status");
  notice.hidden = true;
  document.body.append(notice);
  let noticeTimer;
  function announce(message) {
    clearTimeout(noticeTimer);
    notice.hidden = false;
    notice.textContent = message;
    noticeTimer = setTimeout(() => { notice.hidden = true; }, 3200);
  }

  function dialog(id, title) {
    const node = make("dialog", "lmj lmj-window");
    node.id = id;
    node.setAttribute("aria-labelledby", id + "-title");
    const head = make("div", "lmj-head");
    const name = make("h2", "", title);
    name.id = id + "-title";
    const close = button("lmj-close", "×", () => requestClose(node));
    close.setAttribute("aria-label", "关闭");
    head.append(name, close);
    node.append(head);
    node.addEventListener("keydown", e => e.stopPropagation());
    document.body.append(node);
    return node;
  }
  const methods = dialog("lmj-methods", "方法库");
  const sources = [
    ["环境与风格", "蘇川 · 12 月 11 日", "同花顺全 A、热股、昨日成交前十各自与 10 日线对照。三项分别观察大盘、短线与大容量股。两项站上时，先看是哪两项。", "择时页额外设置了成交额门槛和科技板块过滤，5 日线提示单列。"],
    ["流动性与分歧", "zarili · 复盘笔记", "把全天成交规模和较前一日同时段的增减额放在一起看。先比较前排与后排，再区分局部掉队与板块集体转弱。"],
    ["题材与趋势", "赵子龙 · 第 17、23 课", "分别记录题材情绪所处的 1–9 阶段和趋势板块的 A–C 阶段。市场最高板、主线最高板可能分属不同标的。"],
    ["龙头与跟随", "木子 · 盘中复盘", "回到首板当日核对同批标的。比较谁先走强、谁跟随，以及核心分歧时板块能否承接。"],
    ["结构确认", "缠论 · 分型与中枢", "先定级别、处理包含，再分别记录极值所在的 K 线与确认时的收盘价。底分型、突破、回踩是三个不同的观察时点。"],
    ["执行纪律", "个人预案", "盘前写下触发和失效条件。盘中只核对当时可见的信息。盘后分别记录判断偏差与执行偏差。"]
  ];
  const body = make("div", "lmj-body");
  sources.forEach(([heading, source, ...notes], i) => {
    const item = make("details");
    item.open = i === 0;
    const summary = make("summary");
    const marker = make("small", "", String(i+1).padStart(2,"0"));
    marker.setAttribute("aria-hidden","true");
    summary.append(marker, make("b", "", heading), make("span", "", source));
    item.append(summary, ...notes.map(note => make("p", "", note)));
    body.append(item);
  });
  methods.append(body);
  function openMethods() {
    document.querySelectorAll(".header-pop[open]").forEach(pop => { pop.open = false; });
    if (!methods.open) methods.showModal();
    body.scrollTop = 0;
  }

  const editor = dialog("lmj-edit", "新建预案");
  const form = make("form", "lmj-form");
  form.innerHTML = `
    <div class="lmj-body">
      <div class="lmj-meta">
        <label>市场<select name="market"><option value="A">A 股</option><option value="US">美股</option></select></label>
        <label><span data-day-label>交易日</span><input type="date" name="date" max="9999-12-31" required></label>
        <label>标的<input name="ticker" maxlength="32" placeholder="名称或代码" autocomplete="off" required></label>
      </div>
      <div class="lmj-context" hidden>
        <label class="lmj-index" hidden><input type="checkbox" name="indexFlag"><span></span></label>
        <p data-day-hint hidden></p>
      </div>
      <label>盘前判断<textarea name="thesis" rows="2" maxlength="4000" placeholder="关注理由、走势预期和关键反证" required></textarea></label>
      <details class="lmj-event">
        <summary>消息催化与发布时间 <span>选填</span></summary>
        <div>
          <label>事件与消息来源<input name="catalyst" maxlength="1000" placeholder="例如财报、指引、订单或公告链接"></label>
          <label>首次发布时间（北京时间）<input type="datetime-local" name="published"></label>
        </div>
      </details>
      <div class="lmj-pair">
        <label>触发条件<textarea name="trigger" rows="2" maxlength="2000" placeholder="价格、成交量、确认周期"></textarea></label>
        <label>失效条件<textarea name="invalid" rows="2" maxlength="2000" placeholder="什么情况下放弃这笔计划？"></textarea></label>
      </div>
      <details class="lmj-review">
        <summary>盘后核对<span data-review-label></span></summary>
        <label>执行结果<select name="outcome"></select></label>
        <label>实际走势与执行<textarea name="review" rows="2" maxlength="4000" placeholder="实际发生了什么？下次改哪一点？"></textarea></label>
        <fieldset><legend>偏差标签 · 可多选</legend><div class="lmj-tags"></div></fieldset>
      </details>
    </div>
    <div class="lmj-alert" role="alert" hidden></div>
    <div class="lmj-foot">
      <button type="button" data-remove>删除记录</button>
      <div class="lmj-actions"><button type="button" data-cancel>取消</button><button type="submit" class="lmj-main">保存到本机</button></div>
    </div>`;
  editor.append(form);
  const field = name => form.elements.namedItem(name);
  statuses.forEach(value => field("outcome").add(new Option(value, value)));
  const checkboxes = errors.map(label => {
    const box = make("input");
    box.type = "checkbox";
    box.value = label;
    const wrapper = make("label");
    wrapper.append(box, make("span", "", label));
    q(form, ".lmj-tags").append(wrapper);
    return box;
  });
  const alert = q(form, ".lmj-alert");
  const issue = message => {
    alert.textContent = message;
    alert.hidden = !message;
  };
  let original = null, initial = "", all = [], storageError = false;
  let autoDate = false, seedIndex = "";
  const indexOption = q(form,".lmj-index");
  const dateHint = q(form,"[data-day-hint]");
  const panel = q(form, ".lmj-body");
  const review = q(form,".lmj-review");
  function updateContext() {
    const us = field("market").value === "US";
    q(form, "[data-day-label]").textContent = us ? "交易日（美东）" : "交易日（北京）";
    const symbol = field("ticker").value.trim();
    const idx = window.LongMaiChanStudio?.DEFAULT_INDICES?.find(it => it.code === symbol);
    indexOption.hidden = us || !symbol || (!idx && seedIndex !== symbol);
    if(indexOption.hidden) field("indexFlag").checked = false;
    q(indexOption,"span").textContent = "按" + (idx?.name || "指数") + "回看";
    q(form,".lmj-context").hidden = indexOption.hidden && dateHint.hidden;
  }
  function updateOutcome() {
    q(form,"[data-review-label]").textContent = field("outcome").value;
  }
  review.addEventListener("toggle", () => {
    if (review.open && editor.open && panel.scrollTop+panel.clientHeight < review.offsetTop+review.offsetHeight)
      panel.scrollTop = review.offsetTop;
  });
  field("outcome").onchange = updateOutcome;
  field("ticker").addEventListener("input", () => {
    field("indexFlag").checked = !!seedIndex && seedIndex === field("ticker").value.trim();
    updateContext();
  });
  field("date").addEventListener("input", () => {
    autoDate = false;
    dateHint.hidden = true;
    updateContext();
  });

  function values() {
    return {
      ...Object.fromEntries(fields.map(name => [name, field(name).value.trim()])),
      isIndex: !indexOption.hidden && field("indexFlag").checked,
      tags: checkboxes.filter(box => box.checked).map(box => box.value)
    };
  }
  function dirty() {
    return editor.open && initial !== JSON.stringify(values());
  }
  function allowClose() {
    return !dirty() || confirm("放弃这次尚未保存的修改？");
  }
  function requestClose(node) {
    if (node !== editor || allowClose()) node.close();
  }
  // Chrome may send a non-cancelable native close request after an Escape.
  // Intercept the key before that request so declining discard preserves the draft.
  editor.addEventListener("keydown", event => {
    if (event.key !== "Escape" || event.isComposing) return;
    event.preventDefault();
    if (!event.repeat) requestClose(editor);
  });
  editor.addEventListener("cancel", event => { if (!allowClose()) event.preventDefault(); });
  q(form, "[data-cancel]").onclick = () => requestClose(editor);
  form.addEventListener("input", event => { event.target.setCustomValidity?.(""); issue(""); });
  field("market").onchange = () => {
    if (autoDate) field("date").value = isoDay(field("market").value);
    dateHint.hidden = true;
    updateContext();
  };

  function edit(row = {}, saved = false) {
    if (editor.open) return;
    original = saved ? row : null;
    issue("");
    q(editor, "h2").textContent = saved ? "核对预案" : "新建预案";
    q(form, "[data-remove]").hidden = !saved;
    const market = row.market === "US" ? "US" : "A";
    const seed = { ...row, market, date: day(row.date) || isoDay(market), outcome: row.outcome || statuses[0] };
    for (const name of fields) {
      field(name).value = seed[name] || "";
      field(name).setCustomValidity("");
    }
    autoDate = !saved && !row.date;
    seedIndex = row.isIndex ? row.ticker : "";
    field("indexFlag").checked = !!seedIndex;
    dateHint.textContent = row.note || "";
    dateHint.hidden = !row.note;
    updateContext();
    updateOutcome();
    review.open = saved;
    q(form, ".lmj-event").open = !!(row.catalyst || row.published);
    checkboxes.forEach(box => { box.checked = !!row.tags?.includes(box.value); });
    initial = JSON.stringify(values());
    editor.showModal();
    if (window.matchMedia("(pointer: fine)").matches) {
      field(saved ? "outcome" : row.ticker ? "thesis" : "ticker").focus({ preventScroll: true });
    }
    panel.scrollTop = saved ? review.offsetTop : 0;
  }

  // Read again immediately before writing so unrelated edits in other tabs survive.
  function read() {
    const raw = localStorage.getItem(key);
    const rows = raw === null ? [] : JSON.parse(raw);
    if (Array.isArray(rows)) rows.forEach(r => { r.catalyst ??= ""; r.published ??= ""; });
    if (!Array.isArray(rows) || rows.some(r => !r?.id || fields.some(f => typeof r[f] !== "string") ||
        !Array.isArray(r.tags) || r.tags.some(t => !errors.includes(t)))) throw new Error("invalid journal");
    return rows;
  }
  function reload() {
    try { all = read(); storageError = false; }
    catch { storageError = true; }
    render();
  }
  function commit(remove = false) {
    try {
      const rows = read();
      const index = original ? rows.findIndex(r => r.id === original.id) : -1;
      if (original && (index < 0 || original.updated !== rows[index].updated)) {
        issue("另一页面已改动此记录。请复制未存内容后重新打开。");
        return;
      }
      const now = new Date().toISOString();
      if (remove) rows.splice(index, 1);
      else {
        const row = { ...values(), id: original?.id || recordID(), created: original?.created || now, updated: now };
        if (row.market === "US" && /^[A-Za-z0-9.^-]+$/.test(row.ticker)) row.ticker = row.ticker.toUpperCase();
        if (original) rows[index] = row;
        else rows.unshift(row);
      }
      localStorage.setItem(key, JSON.stringify(rows));
    } catch {
      issue("保存失败。请检查站点存储权限和可用空间，先复制这次输入的内容。");
      return;
    }
    editor.close();
    reload();
    announce(remove ? "记录已删除" : "已保存至交易日志");
  }
  form.addEventListener("submit", event => {
    event.preventDefault();
    for (const name of ["ticker", "thesis"]) {
      if (!field(name).value.trim()) {
        field(name).setCustomValidity("请填写内容");
        field(name).reportValidity();
        return;
      }
    }
    commit();
  });
  q(form, "[data-remove]").onclick = () => {
    if (original && confirm("确定删除这条交易日志？删除后无法恢复。")) commit(true);
  };
  window.addEventListener("storage", event => { if (event.key === key || event.key === null) reload(); });

  function render() {
    const summary = q(list, ".lmj-summary"), items = q(list, ".lmj-items"), freq = q(list, ".lmj-freq");
    freq.hidden = true;
    freq.replaceChildren();
    newTabCount.hidden = !all.length;
    newTabCount.textContent = all.length;
    items.replaceChildren();
    summary.replaceChildren();
    q(list, "[data-export]").hidden = storageError || !all.length;
    q(list, ".lmj-filters").hidden = storageError || !all.length;
    summary.hidden = storageError || !all.length;
    if (storageError) {
      items.append(make("p", "lmj-blank", "暂时无法读取日志。请检查浏览器的站点存储权限。"));
      return;
    }
    const market = q(list, "[data-market]").value, status = q(list, "[data-status]").value;
    const text = q(list, "[data-search]").value.trim().toLowerCase();
    const rows = all.filter(r => (!market || r.market === market) &&
      (!status || (status === "pending") === (r.outcome === statuses[0])) &&
      (!text || [...fields.map(f => r[f]), ...r.tags].join(" ").toLowerCase().includes(text)))
      .sort((a,b) => b.date.localeCompare(a.date) || String(b.updated).localeCompare(String(a.updated)));
    const today = { A:isoDay("A"), US:isoDay("US") };
    const reviewed = rows.filter(r => r.outcome !== statuses[0]);
    const frequency = errors.map(tag => [tag, reviewed.filter(r => r.tags.includes(tag)).length])
      .filter(([,n]) => n).sort((a,b) => b[1] - a[1]);
    const metrics = [["待复盘", rows.length - reviewed.length], ["已复盘", reviewed.length]];
    for (const [label, count] of metrics) {
      const stat = make("div");
      stat.append(make("span", "", label), make("b", "", count));
      summary.append(stat);
    }
    if (frequency.length) {
      freq.hidden = false;
      freq.append(make("span", "", "执行偏差"), make("strong", "", frequency.map(([tag,n]) => tag + " " + n + " 次").join("　")));
    }
    if (!rows.length) {
      const blank = make("div", "lmj-blank");
      blank.append(make("b", "", all.length ? "没有匹配的记录" : "先写下判断，收盘后回来核对"),
        make("p", "", all.length ? "调整市场、进度或搜索内容。" : "也可以在盘前候选中点「写预案」，自动带入触发和失效条件。"));
      if (all.length) blank.append(button("", "重置筛选", () => {
        list.querySelectorAll(".lmj-filters > *").forEach(input => { input.value = ""; });
        render();
      }));
      items.append(blank);
    }
    for (const r of rows) {
      const row = make("article", "lmj-row");
      const top = make("div", "lmj-top");
      top.append(make("span", "lmj-label", r.isIndex ? "A 股指数" : marketName(r.market)), make("b", "", r.ticker),
        make("time", "", r.date), make("span", r.outcome === statuses[0] ? "lmj-pending" : "", r.outcome));
      row.append(top, make("p", "lmj-thesis", r.thesis));
      const tools = make("div", "lmj-row-tools");
      const details = make("details");
      details.append(make("summary", "", "详情"));
      const news = [];
      if (r.catalyst) news.push(["催化", r.catalyst]);
      if (r.published) news.push(["发布", r.published.replace("T"," ") + " 北京时间"]);
      for (const [title,value] of [...news,["触发",r.trigger],["失效",r.invalid],["盘后",r.review],["偏差",r.tags.join("、")]]) {
        if (!value) continue;
        const block = make("div");
        block.append(make("b", "", title), make("p", "", value));
        details.append(block);
      }
      // A record only requests external market data on an explicit chart action.
      const isUS = r.market === "US";
      const chartable = isUS ? /^(?:[A-Z][A-Z0-9.\-]{0,13}|\.(?:IXIC|INX|DJI))$/.test(r.ticker) : /^\d{6}$/.test(r.ticker);
      if (chartable && validDay(r.date) && r.date <= today[r.market]) {
        const chart = button("lmj-chart", "回看 K 线", () => {
          if (isUS) {
            window.LM.switchTab("p08");
            window.LongMaiUSStudio.loadTicker(r.ticker, "day", false, r.date.replaceAll("-", ""));
          } else {
            window.LongMaiChanStudio.openStockInChan(r.ticker, "", r.isIndex === true, r.date.replaceAll("-", ""));
          }
        });
        chart.title = "查看截至 " + r.date + " 的日线";
        tools.append(chart);
      }
      if (details.children.length > 1) tools.append(details);
      if (tools.children.length) row.append(tools);
      row.append(button("lmj-edit-btn", r.outcome === statuses[0] ? "写复盘" : "编辑", () => edit(r,true)));
      items.append(row);
    }
  }

  function exportCSV() {
    // Quote every field and guard spreadsheet formula prefixes, including pasted whitespace.
    const encode = value => {
      const v = String(value);
      return '"' + (/^[\s\uFEFF]*[+=@\-]/.test(v) ? "'" : "") + v.replace(/"/g, '""') + '"';
    };
    const rows = [["市场","日期","标的","盘前判断","事件与消息来源","首次发布时间（北京时间）","触发条件","失效条件","结果","盘后核对","偏差标签","创建时间 UTC","更新时间 UTC","A 股指数"]];
    for (const r of all) rows.push([marketName(r.market), r.date, r.ticker, r.thesis, r.catalyst, r.published.replace("T"," "), r.trigger, r.invalid, r.outcome, r.review, r.tags.join("、"), r.created || "", r.updated || "", r.isIndex ? "是" : ""]);
    const download = make("a");
    download.download = "龙脉_全部交易日志_" + isoDay("A") + ".csv";
    download.href = URL.createObjectURL(new Blob(["\uFEFF", rows.map(row => row.map(encode).join(",")).join("\r\n")], { type: "text/csv;charset=utf-8" }));
    document.body.append(download);
    download.click();
    download.remove();
    setTimeout(() => URL.revokeObjectURL(download.href), 30000);
  }
  q(list, "[data-new]").onclick = () => edit({market:q(list,"[data-market]").value});
  q(list, "[data-methods]").onclick = openMethods;
  q(list, "[data-export]").onclick = exportCSV;
  q(list, "[data-export]").title = "导出全部记录，包含已筛掉的内容";
  q(list, ".lmj-filters").addEventListener("input", render);
  function openList() {
    window.LM.switchTab("p02");
    journalTab.click();
    document.getElementById("appSidebar")?.classList.remove("mobile-open");
    document.getElementById("sbBackdrop")?.classList.remove("open");
    document.getElementById("mbMoreBackdrop")?.classList.remove("open");
    document.querySelectorAll(".header-pop[open]").forEach(pop => { pop.open = false; });
    window.scrollTo({top:0, behavior:"instant"});
  }
  const rail = document.getElementById("lmJournal");
  const planLink = q(document, '#appSidebar [data-tab-go="p02"]');
  const crumb = document.getElementById("pageCrumb");
  function updateNavigation() {
    const active = host.classList.contains("active");
    const selected = active && !list.hidden;
    rail?.classList.toggle("active", selected);
    if (selected) rail?.setAttribute("aria-current","page");
    else rail?.removeAttribute("aria-current");
    planLink?.classList.toggle("active", active && !selected);
    if (active && crumb) crumb.textContent = selected ? "交易日志" : "明日预案";
  }
  new MutationObserver(updateNavigation).observe(host, {attributes:true, attributeFilter:["class"]});
  // V9 remains responsible for the stock, auction, PK and trend panels.
  document.addEventListener("click", event => {
    if (!list.hidden && event.target.closest('[data-tab-go="p02"]')) {
      q(nav, '[data-p02-sub="cards"]').click();
      window.scrollTo({top:0, behavior:"instant"});
      return;
    }
    const target = event.target.closest("[data-p02-sub]");
    if (!target) return;
    list.hidden = target !== journalTab;
    if (!list.hidden) reload();
    updateNavigation();
    if (nav.contains(target)) {
      nav.scrollLeft = Math.max(0, target.offsetLeft - nav.offsetLeft - (nav.clientWidth - target.offsetWidth)/2);
    }
  });

  function promote(card) {
    const texts = selector => [...card.querySelectorAll(selector)].map(node => node.textContent.trim());
    let [bid, trigger, invalid] = texts(".plan-st-rline > :last-child, .if-tbl-cell, .if-kv .kv");
    if (card.classList.contains("if-card")) invalid = q(card, ".if-ban-line")?.textContent.replace(/^ELSE 禁买红线[：:]?/, "");
    const name = q(card, ".anom-st-name, .pk-name, td:first-child b")?.textContent.trim();
    const session = nextSession(window.LM?.ST?.selectedYmd);
    edit({market:"A", ticker:card.dataset.openCode, ...session, thesis:[name,bid && "竞价门槛 " + bid].filter(Boolean).join("　"), trigger, invalid});
  }
  function linkCards() {
    grid.querySelectorAll(".plan-st-card[data-open-code], .if-card[data-open-code], tr[data-open-code]").forEach(card => {
      if (q(card,".lmj-promote")) return;
      const target = card.matches("tr") ? card.cells[card.cells.length-1] : q(card,".anom-st-foot, .if-meta");
      if (!target) return;
      const b = button("lmj-promote", "写预案", e => {
        e.preventDefault();
        e.stopPropagation();
        promote(card);
      });
      b.setAttribute("aria-label",card.dataset.openCode + " 写预案");
      target.append(b);
    });
  }
  new MutationObserver(linkCards).observe(grid,{childList:true});
  window.LongMaiJournal = { openMethods, openList, create: seed => edit(seed) };
  linkCards();
  reload();
})();
