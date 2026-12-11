// 龙头周期 · trace the same first-limit cohort as of the selected trading day.
(() => {
  "use strict";
  const lm = window.LM;
  const host = document.getElementById("panel-p03");
  const tower = document.getElementById("ladderTower");
  const header = document.getElementById("sec03");
  if (!lm || !host || !tower || !header) return;
  const { ST } = lm;
  const escape = value => String(value ?? "").replace(/[&<>"']/g, ch =>
    ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[ch]);
  const day = date => date ? date.slice(4, 6) + "/" + date.slice(6) : "—";
  const board = stock => Math.max(1, +stock?.lbc || 1);
  const sector = stock => /^(其他|短线连板|-+)$/.test(stock?.hybk) ? "" : stock?.hybk || "";
  const byStrength = (a, b) => board(b) - board(a) || (+b.fund || 0) - (+a.fund || 0);
  const card = document.createElement("section");
  card.id = "lmPeers";
  card.setAttribute("aria-label", "同日首板与连板跟踪");
  header.after(card);
  const choices = { code: "", date: "", scope: "all", all: false, expanded: false, explain: false };

  function dailyPool(date) {
    const raw = ST.dayCache.get(date)?.zt;
    // A summary archive without the stock list cannot establish a broken run.
    if (!raw?.pool?.length) return null;
    const stocks = new Map();
    for (const item of raw.pool) {
      const code = String(item.c);
      if (!/^\d{6}$/.test(code)) continue;
      const other = stocks.get(code);
      if (!other || byStrength(item, other) < 0) stocks.set(code, item);
    }
    return stocks.size ? { stocks, complete: stocks.size >= (Number(raw.total) || 0) } : null;
  }

  function headings(dates, date, current) {
    const summary = lm.getDaySummary(date);
    const prev = lm.getDaySummary(dates.at(-2));
    const sh = ST.sseBars.find(bar => bar.ymd === date);
    const growth = ST.cybBars.find(bar => bar.ymd === date);
    const stage = window.LongMaiCycle.classify(summary, prev, sh, growth);
    const score = summary?.emoScore;
    const name = current[0]?.n || summary?.topName;
    const height = current.length ? board(current[0]) : summary?.maxB;
    const maxTies = current.filter(row => board(row) === height).length;
    const top = name && name !== "-" && height ? escape(name) + " " + height + "板" + (maxTies > 1 ? " 等" + maxTies + "只" : "") : "—";
    const ups = current.filter(x => board(x) >= 2);
    const bands = [1,2,3,4].map(n => current.filter(s => n === 4 ? board(s) >= 4 : board(s) === n).length);
    const bars = bands.map((count,i) => '<span><i style="height:' + Math.round(28*count/Math.max(1,...bands)) + 'px"></i>' + ['首板','二板','三板','四板及以上'][i] + ' <b>' + count + '</b></span>').join("");
    return '<div class="lp-summary"><div><small>市场最高板　' + day(date) + '</small><strong>' + top +
      '</strong></div><div><small>市场阶段　' + (Number.isFinite(score) ? score + "°" : "") +
      '</small><strong>' + escape(stage.label) + '</strong></div>' +
      (current.length ? '<div class="lp-bands" aria-label="涨停梯队分布，共' + ups.length + '只连板">' + bars + '</div>' : '') +
      '<details class="lp-help"' + (choices.explain ? " open" : "") + '><summary>判断依据</summary><div>' +
      '<b>市场阶段</b>　' + escape(stage.reason) +
      '<br><b>天梯温度</b>　用涨跌停、炸板率、连板高度和上证涨跌幅计算。天梯分档独立于总览，常规 37–49° 记为混沌分歧，高炸板等条件优先。' +
      '<br><b>周期区段</b>　温度 ≥55° 且跌停少于 15 家，或涨停 ≥120 家且炸板率低于 35%，归入主升。其余有数据的日期归入分歧或冰点区段。' +
      '<br><b>同日首板</b>　以复盘日的连板数回推起点，核对该日首板池，逐日记录入池情况。按股票代码匹配，行业沿用首板日分类。最高板与板块带动性分开观察。' +
      '</div></details></div>';
  }

  function peerTable(pools, dates, lead) {
    const seed = pools[0]?.stocks.get(String(lead.c));
    if (!seed || board(seed) !== 1) {
      return '<div class="lp-empty">' + day(dates[0]) + (pools[0] ? ' 的首板记录与当前连板数不一致，暂不推算。' : ' 首板明细待补齐，暂不比较同期标的。') + '</div>';
    }
    const theme = sector(seed);
    const peers = Array.from(pools[0].stocks.values()).filter(stock => board(stock) === 1);
    const same = peers.filter(stock => theme && sector(stock) === theme);
    const subset = choices.scope === "same" && theme ? same : peers;
    const rows = subset.map(stock => {
      const code = String(stock.c);
      const values = pools.map(p => {
        const match = p?.stocks.get(code);
        return match ? board(match) : (p?.complete ? 0 : null);
      });
      const peak = Math.max(...values.filter(Number.isFinite));
      return { stock, values, peak, code, chosen: code === String(lead.c) };
    }).sort((a,b) => Number(b.chosen) - Number(a.chosen) || b.peak-a.peak || b.values.at(-1)-a.values.at(-1) || byStrength(a.stock,b.stock));
    const show = choices.all ? rows : rows.slice(0,5);
    const rowHTML = show.map(({stock,values,code,chosen}) => {
      const trace = values.map((value,i) => {
        const broken = value === 0 && values[i-1] > 0;
        const label = value === null ? "待补" : value ? value + "板" : broken ? "断板" : "—";
        return '<td><span class="' + (value ? "lp-rise" : broken ? "lp-fall" : "") + '">' + label + '</span></td>';
      }).join("");
      return '<tr class="' + (chosen ? "lp-current" : "") + '"><th scope="row"><button type="button" data-open-code="' + code +
        '">' + escape(stock.n || code) + '</button><small>' + escape(sector(stock) || code) + '</small></th>' + trace + '</tr>';
    }).join("");
    return '<div class="lp-subnav"><div role="group" aria-label="首板范围"><button type="button" data-lp-scope="all" aria-pressed="' +
      (choices.scope === "all" || !theme) + '">全部首板 ' + peers.length + '</button>' +
      (theme ? '<button type="button" data-lp-scope="same" aria-pressed="' + (choices.scope === "same") + '">' + escape(theme) + ' ' + same.length + '</button>' : '') +
      '</div><span>按期间最高连板排序</span></div>' +
      '<div class="lp-scroll" role="region" aria-label="同期首板逐日表现" tabindex="0"><table><thead><tr><th scope="col">股票 / 板块</th>' +
      dates.map(d => '<th scope="col"><button type="button" data-lp-date="' + d + '" title="复盘 ' + day(d) + '">' + day(d) + '</button></th>').join("") +
      '</tr></thead><tbody>' + rowHTML + '</tbody></table></div><div class="lp-foot"><span>断板为上日涨停、本日离开涨停池。横线为未入池，待补为明细缺失。</span>' +
      (rows.length > 5 ? '<button type="button" data-lp-more aria-expanded="' + choices.all + '">' + (choices.all ? '收起' : '查看全部 ' + rows.length + ' 只') + '</button>' : '') + '</div>';
  }

  function archive(date) {
    const dates = Object.keys(ST.localArchive).filter(d => /^\d{8}$/.test(d) && d <= date).sort().slice(-10).reverse();
    if (!dates.length) return "";
    const rows = dates.map(d => {
      const s = ST.localArchive[d];
      return '<tr><th scope="row">' + day(d) + '</th><td>' + escape(s.topName || "—") +
        '</td><td>' + escape(s.maxB ?? "—") + '</td><td>' + escape(s.ztTotal ?? "—") +
        '</td><td>' + escape(s.dtTotal ?? "—") + '</td><td>' + escape(s.blowRate ?? "—") + '%</td></tr>';
    }).join("");
    return '<div class="lp-scroll" role="region" aria-label="近期归档" tabindex="0"><table class="lp-archive">' +
      '<thead><tr><th>复盘归档</th><th>高标代表</th><th>最高板</th><th>涨停</th><th>跌停</th><th>炸板率</th></tr></thead>' +
      '<tbody>' + rows + '</tbody></table></div>';
  }

  function render(focus) {
    const date = ST.selectedYmd || Object.keys(ST.localArchive).sort().at(-1);
    if (!date) {
      card.innerHTML = '<div class="lp-empty">等待连板与复盘数据</div>';
      return;
    }
    const dates = ST.sseBars.map(b => b.ymd).filter(d => d <= date);
    const today = dailyPool(date);
    const current = today ? Array.from(today.stocks.values()).sort(byStrength) : [];
    if (choices.date !== date) {
      Object.assign(choices, { date, code:"", scope:"all", all:false });
    }
    const lead = current.find(s => String(s.c) === choices.code) || current[0];
    let html = headings(dates,date,current);
    if (lead && dates.at(-1) === date && board(lead) <= dates.length) {
      const days = dates.slice(-board(lead));
      const pools = days.map(dailyPool);
      const options = current.map(s => '<option value="' + s.c + '"' + (s===lead ? " selected" : "") + '>' +
        escape(s.n || s.c) + ' · ' + board(s) + '板</option>').join("");
      html += '<div class="lp-picker"><label>同日首板<select aria-label="对照标的">' + options + '</select></label>' +
        '<span>' + day(days[0]) + (days.length > 1 ? ' → ' + day(date) : '') + '</span><button type="button" aria-expanded="' + choices.expanded +
        '" data-lp-toggle>' + (choices.expanded ? '收起对照' : '对照同期') + '</button></div>';
      if (choices.expanded) html += peerTable(pools,days,lead);
    } else {
      html += '<div class="lp-empty">当前显示归档摘要，完整涨停池加载后可对照同日首板。</div>' + archive(date);
    }
    if (choices.explain === !!card.querySelector(".lp-help[open]") && card._rendered === html) return;
    const selector = focus || (card.contains(document.activeElement) ? document.activeElement.matches("select") ? "select" : null : null);
    const oldScroll = card.querySelector(".lp-scroll")?.scrollLeft || 0;
    card.innerHTML = html;
    card._rendered = html;
    const scroll = card.querySelector(".lp-scroll");
    if(scroll) scroll.scrollLeft = oldScroll;
    if(selector) card.querySelector(selector)?.focus({preventScroll:true});
  }

  card.addEventListener("toggle", event => {
    if (event.target.matches(".lp-help")) choices.explain = event.target.open;
  }, true);
  card.addEventListener("change", event => {
    if (!event.target.matches("select")) return;
    Object.assign(choices,{code:event.target.value, scope:"all",all:false,expanded:true});
    render("select");
  });
  card.addEventListener("click", event => {
    const btn = event.target.closest("button");
    if (!btn) return;
    if (btn.dataset.lpDate) {lm.selectReviewDate(btn.dataset.lpDate,true); return;}
    if (btn.hasAttribute("data-lp-toggle")) {choices.expanded=!choices.expanded; render("[data-lp-toggle]");}
    if (btn.hasAttribute("data-lp-more")) {choices.all=!choices.all; render("[data-lp-more]");}
    if (btn.dataset.lpScope) {choices.scope=btn.dataset.lpScope; choices.all=false; render('[data-lp-scope="'+choices.scope+'"]');}
  });

  function update() {
    if (!host.classList.contains("active")) return;
    const names = {
      "btnExPanLeft":"向前", "btnExPanRight":"最新", "btnExExtend":"再看 10 日", "btnExportExcelCsv":"导出 CSV"
    };
    for (const [id,text] of Object.entries(names)) {
      const el=document.getElementById(id);
      if (el) el.textContent = text;
    }
    const titles = {both:"天梯与情绪",ladder:"仅天梯",emo:"仅情绪",smart:"历史核心",full3:"全部三板以上"};
    tower.querySelectorAll("[data-ex-fusion], [data-ex-scope]").forEach(el => {
      el.title=el.title || el.textContent.trim();
      el.textContent=titles[el.dataset.exFusion || el.dataset.exScope];
    });
    const title = document.getElementById("ladderTitle");
    if (title && tower.firstElementChild) title.textContent = "连板天梯与情绪周期";
    tower.querySelectorAll(".ex-cell-empty").forEach(td => {
      if (td.textContent.trim() !== "加载中…") return;
      const dateHeader=tower.querySelector('thead th[data-col-i="'+td.dataset.colI+'"]');
      if (window._exFailedSet?.has(dateHeader?.dataset.exDate)) td.textContent="暂缺";
    });
    render();
  }
  new MutationObserver(update).observe(tower,{childList:true});
  new MutationObserver(update).observe(host,{attributes:true,attributeFilter:["class"]});
  const summaryDate = document.getElementById("briefDate");
  if (summaryDate) new MutationObserver(() => {
    if (host.classList.contains("active") && !ST.selectedYmd) render();
  }).observe(summaryDate,{childList:true});
  update();
})();
