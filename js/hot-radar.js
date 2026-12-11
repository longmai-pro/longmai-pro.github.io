/* ==========================================================================
   LongMai v21.0 · Multi-Platform Hot Stock Consensus & Ranking Radar Engine
   --------------------------------------------------------------------------
   - 5 Direct Browser Real-Time Platforms:
       东方财富人气榜 (POST CORS) · 同花顺人气榜 (GET CORS) ·
       百度股市通热搜 (JSONP) · 同花顺飙升榜 (GET CORS) · 选股宝异动热榜 (GET CORS)
   - 3 Cloud Snapshot + Live Browser Quote Platforms:
       淘股吧人气榜 · 财联社热股榜 · 雪球热股榜 (./data/hot_ranks.json + qt.gtimg.cn)
   - Weighted Multi-Platform Consensus Engine -> 热门聚合 TOP 10
   - 100% Native Integration with LongMai Stock Drawer (日K+分时) & 自选盯盘
   ========================================================================== */
(() => {
  "use strict";

  const PLATFORMS = [
    {
      id: "em",
      name: "东方财富",
      short: "东财",
      mono: "东",
      badge: "人气榜",
      weight: 1.25,
      direct: true,
      core: true,
      descLive: "浏览器直连东财人气官方接口 · 腾讯行情实时补齐",
      descSnap: "东财人气榜云端快照 · 腾讯行情实时补齐"
    },
    {
      id: "ths",
      name: "同花顺",
      short: "同花顺",
      mono: "同",
      badge: "人气榜",
      weight: 1.25,
      direct: true,
      core: true,
      descLive: "浏览器直连同花顺全网人气官方 API · 含核心概念逻辑",
      descSnap: "同花顺人气榜云端快照 · 腾讯行情实时补齐"
    },
    {
      id: "tgb",
      name: "淘股吧",
      short: "淘股吧",
      mono: "淘",
      badge: "人气榜",
      weight: 1.20,
      direct: false,
      core: true,
      descLive: "淘股吧 1 小时人气热股 · 含核心题材与连板高度",
      descSnap: "淘股吧 1 小时热股快照 · 腾讯实时行情独立补齐"
    },
    {
      id: "cls",
      name: "财联社",
      short: "财联社",
      mono: "财",
      badge: "热股榜",
      weight: 1.15,
      direct: false,
      core: true,
      descLive: "财联社星矿热股人气榜 · 含名次变动",
      descSnap: "财联社星矿热股快照 · 腾讯实时行情独立补齐"
    },
    {
      id: "baidu",
      name: "百度股市通",
      short: "百度",
      mono: "百",
      badge: "热搜榜",
      weight: 1.00,
      direct: true,
      core: false,
      descLive: "浏览器 JSONP 直连百度股市通综合热搜 · 含排名跃升",
      descSnap: "百度股市通热搜快照 · 腾讯行情实时补齐"
    },
    {
      id: "ths_soar",
      name: "同花顺飙升",
      short: "飙升",
      mono: "飙",
      badge: "飙升榜",
      weight: 0.95,
      direct: true,
      core: false,
      descLive: "浏览器直连同花顺 1 小时热度飙升榜 · 捕捉盘中突发点火",
      descSnap: "同花顺飙升榜快照 · 腾讯行情实时补齐"
    },
    {
      id: "xgb",
      name: "选股宝",
      short: "选股宝",
      mono: "选",
      badge: "异动热榜",
      weight: 0.95,
      direct: true,
      core: false,
      descLive: "浏览器直连选股宝盘中涨停/异动催化池 · 含题材与原因",
      descSnap: "选股宝异动热榜快照 · 腾讯行情实时补齐"
    },
    {
      id: "xueqiu",
      name: "雪球",
      short: "雪球",
      mono: "雪",
      badge: "热股榜",
      weight: 0.90,
      direct: false,
      core: false,
      descLive: "雪球 24H/1H 热门关注榜 · 捕捉大资金与社区共识",
      descSnap: "雪球热门关注快照 · 腾讯实时行情独立补齐"
    }
  ];

  const HR = {
    mounted: false,
    loading: false,
    preset: "all",       // "all" | "core4" | "live5"
    filter: "all",       // "all" | "multi" | "zt" | "fb"
    query: "",
    source: "em",
    showAllConsensus: false,
    compactCols: {},     // { em: true, ... }
    data: {},            // { em: [...], ths: [...], ... }
    mode: {},            // { em: "live" | "snap", ... }
    updatedAt: {},       // { em: "14:52", ... }
    snapUpdatedShort: "",
    lastSyncStr: "",
    quotes: new Map()    // code -> { name, px, pct, amtYi }
  };

  const getLM = () => window.LM;

  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[c]));

  function cleanCode(raw) {
    const m = String(raw || "").match(/(\d{6})/);
    return m ? m[1] : "";
  }

  function isValidAShare(code, name = "") {
    if (!code || code.length !== 6) return false;
    if (/^[489]/.test(code)) return false;
    const nm = String(name || "").toUpperCase();
    if (nm.includes("ST") || nm.includes("退")) return false;
    return /^(00|30|60|68)/.test(code);
  }

  function codeToSym(code) {
    return (/^[659]/.test(code) ? "sh" : "sz") + code;
  }

  function nowHm() {
    return new Date().toLocaleTimeString("zh-CN", {timeZone:"Asia/Shanghai", hour:"2-digit", minute:"2-digit", hourCycle:"h23"});
  }

  function fmtPct(v) {
    if (!Number.isFinite(v)) return "--";
    return `${v > 0 ? "+" : ""}${v.toFixed(2)}%`;
  }

  function pctBadgeCls(v, st, code = "") {
    if (!Number.isFinite(v)) return "flat";
    const is20 = /^(30|68)/.test(code);
    const isLimitUp = st?.isZT || (is20 ? v >= 19.6 : v >= 9.75);
    if (isLimitUp) return "zt";
    if (v > 0) return "up";
    if (v < 0) return "dn";
    return "flat";
  }

  function platColor(id) {
    return ({
      em: "#DC2626", ths: "#E11D48", tgb: "#2563EB", cls: "#0D9488",
      baidu: "#6366F1", ths_soar: "#EA580C", xgb: "#16A34A", xueqiu: "#0284C7"
    })[id] || "#64748B";
  }

  // --- Batch Tencent qt.gtimg.cn Zero-CORS Live Quotes ---
  function fetchTencentBatch(codes, ms = 5000) {
    const uniq = [...new Set(codes.filter((c) => /^\d{6}$/.test(c)))];
    if (!uniq.length) return Promise.resolve();
    const chunks = [];
    for (let i = 0; i < uniq.length; i += 55) chunks.push(uniq.slice(i, i + 55));

    const loadChunk = (chunk) => new Promise((resolve) => {
      const syms = chunk.map(codeToSym);
      const s = document.createElement("script");
      s.charset = "gbk";
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        clearTimeout(t);
        if (s.parentNode) s.parentNode.removeChild(s);
        chunk.forEach((code) => {
          const sym = codeToSym(code);
          const raw = window["v_" + sym];
          if (!raw || typeof raw !== "string") return;
          const p = raw.split("~");
          if (p.length < 38) return;
          const name = (p[1] || "").trim();
          const px = parseFloat(p[3]) || 0;
          const prev = parseFloat(p[4]) || 0;
          const pct = Number.isFinite(parseFloat(p[32]))
            ? parseFloat(p[32])
            : (prev > 0 && px > 0 ? +(((px / prev) - 1) * 100).toFixed(2) : 0);
          const amtYi = Number.isFinite(parseFloat(p[37])) ? +(parseFloat(p[37]) / 1e4).toFixed(2) : 0;
          HR.quotes.set(code, { name, px: +px.toFixed(2), pct: +pct.toFixed(2), amtYi });
        });
        resolve();
      };
      const t = setTimeout(finish, ms);
      s.onload = finish;
      s.onerror = finish;
      s.src = `https://qt.gtimg.cn/q=${syms.join(",")}`;
      document.head.appendChild(s);
    });

    return Promise.all(chunks.map(loadChunk));
  }

  // --- JSONP helper for Baidu Hotrank ---
  let _cbSeq = 0;
  function fetchBaiduJsonp(ms = 6500) {
    return new Promise((resolve) => {
      const cb = `__lmBaiduHot_${++_cbSeq}_${Date.now()}`;
      const s = document.createElement("script");
      let done = false;
      const clean = () => {
        clearTimeout(t);
        if (s.parentNode) s.parentNode.removeChild(s);
        try { delete window[cb]; } catch { window[cb] = undefined; }
      };
      const t = setTimeout(() => { if (!done) { done = true; clean(); resolve(null); } }, ms);
      window[cb] = (d) => { if (!done) { done = true; clean(); resolve(d); } };
      s.onerror = () => { if (!done) { done = true; clean(); resolve(null); } };
      s.src = `https://finance.pae.baidu.com/vapi/v1/hotrank?product=stock&financeType=stock&market=ab&rn=30&cb=${cb}`;
      document.head.appendChild(s);
    });
  }

  async function fetchJsonSafe(url, opts = {}, ms = 6500) {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), ms);
    try {
      const r = await fetch(url, { ...opts, signal: ctrl.signal });
      clearTimeout(t);
      if (!r.ok) return null;
      return await r.json();
    } catch {
      clearTimeout(t);
      return null;
    }
  }

  // --- Individual Live Platform Fetchers ---
  async function fetchLiveEM() {
    const d = await fetchJsonSafe("https://emappdata.eastmoney.com/stockrank/getAllCurrentList", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        appId: "appId01",
        globalId: "786e4c21-70dc-435a-93bb-38",
        marketType: "",
        pageNo: 1,
        pageSize: 35
      })
    });
    const rows = d?.data;
    if (!Array.isArray(rows) || !rows.length) return null;
    const out = [];
    for (const row of rows) {
      const code = cleanCode(row.sc);
      if (!isValidAShare(code)) continue;
      const rk = Number(row.rk) || out.length + 1;
      const delta = Number(row.hisRc ?? row.rc ?? 0) || 0;
      out.push({
        rank: rk,
        code,
        name: "",
        delta,
        tag: "东方财富人气",
        metric: "",
        reason: `东方财富人气第${rk}名`,
        pct: null,
        px: null,
        amtYi: null
      });
      if (out.length >= 30) break;
    }
    return out.length ? out : null;
  }

  async function fetchLiveTHS(listType = "normal", period = "day") {
    const d = await fetchJsonSafe(
      `https://dq.10jqka.com.cn/fuyao/hot_list_data/out/hot_list/v1/stock?stock_type=a&type=${period}&list_type=${listType}`
    );
    const list = d?.data?.stock_list;
    if (!Array.isArray(list) || !list.length) return null;
    const out = [];
    for (const row of list) {
      const code = cleanCode(row.code);
      const name = String(row.name || "").trim();
      if (!isValidAShare(code, name)) continue;
      const rk = out.length + 1;
      const rateVal = parseFloat(row.rate) || 0;
      const rateFmt = rateVal >= 10000 ? `${(rateVal / 1e4).toFixed(1)}万` : (rateVal > 0 ? `${Math.round(rateVal)}` : "");
      const concepts = row.tag?.concept_tag || [];
      const popTag = row.tag?.popularity_tag || "";
      const tag = concepts[0] || popTag || (listType === "skyrocket" ? "同花顺飙升" : "同花顺人气榜");
      const rawLines = String(row.analyse || "").split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
      const pickedLine = rawLines.find((s) => s.length > 8 && !/^[\u4e00-\u9fa5A-Za-z]{2,8}[：:]$/.test(s)) || rawLines[0] || "";
      let analyse = pickedLine.replace(/^\d+[、.．]\s*/, "").trim();
      if (analyse.length > 58) analyse = analyse.slice(0, 58) + "…";
      const pct = Number.isFinite(Number(row.rise_and_fall)) ? +Number(row.rise_and_fall).toFixed(2) : null;
      const delta = Number.isFinite(parseInt(row.rank_change, 10)) ? parseInt(row.rank_change, 10) : 0;
      out.push({
        rank: rk,
        code,
        name,
        delta,
        tag,
        metric: rateFmt ? `${rateFmt}热度` : popTag,
        reason: analyse || "",
        pct,
        px: null,
        amtYi: null
      });
      if (out.length >= 30) break;
    }
    return out.length ? out : null;
  }

  async function fetchLiveBaidu() {
    const d = await fetchBaiduJsonp(6500);
    const body = d?.Result?.body;
    if (!Array.isArray(body) || !body.length) return null;
    const out = [];
    for (const row of body) {
      if (!Array.isArray(row) || row.length < 7) continue;
      const name = String(row[0] || "").trim();
      const code = cleanCode(row[4]);
      if (!isValidAShare(code, name)) continue;
      const rk = out.length + 1;
      const pct = parseFloat(String(row[1] || "").replace(/[%+]/g, ""));
      const heatNum = parseFloat(row[2]);
      const heatFmt = Number.isFinite(heatNum)
        ? (heatNum >= 10000 ? `${(heatNum / 1e4).toFixed(1)}万` : String(Math.round(heatNum)))
        : "";
      const sector = String(row[3] || "").trim() || "百度热搜";
      const delta = parseInt(row[6], 10) || 0;
      out.push({
        rank: rk,
        code,
        name,
        delta,
        tag: sector,
        metric: heatFmt ? `搜 ${heatFmt}` : "",
        reason: `百度股市通热搜第${rk}名 · ${sector}${delta > 0 ? ` · 排名跃升+${delta}` : ""}`,
        pct: Number.isFinite(pct) ? +pct.toFixed(2) : null,
        px: null,
        amtYi: null
      });
      if (out.length >= 30) break;
    }
    return out.length ? out : null;
  }

  async function fetchLiveXGB() {
    const d = await fetchJsonSafe("https://flash-api.xuangubao.cn/api/surge_stock/stocks?normal=true&uplimit=true");
    const fields = d?.data?.fields;
    const rows = d?.data?.items;
    if (!Array.isArray(fields) || !Array.isArray(rows) || !rows.length) return null;
    const idxOf = (k) => fields.indexOf(k);
    const iCode = idxOf("code"), iName = idxOf("prod_name"), iPx = idxOf("cur_price"),
      iPcr = idxOf("px_change_rate"), iDesc = idxOf("description"), iPlates = idxOf("plates"),
      iUp = idxOf("up_limit"), iBoard = idxOf("m_days_n_boards");
    const out = [];
    for (const r of rows) {
      const code = cleanCode(r[iCode]);
      const name = String(r[iName] || "").trim();
      if (!isValidAShare(code, name)) continue;
      const rk = out.length + 1;
      const plates = Array.isArray(r[iPlates]) ? r[iPlates].map((p) => p?.name).filter(Boolean) : [];
      const board = String(r[iBoard] || "").trim();
      let desc = String(r[iDesc] || "").trim();
      if (desc.length > 62) desc = desc.slice(0, 62) + "…";
      const pct = Number.isFinite(Number(r[iPcr])) ? +(Number(r[iPcr]) * 100).toFixed(2) : null;
      const px = Number.isFinite(Number(r[iPx])) ? +Number(r[iPx]).toFixed(2) : null;
      out.push({
        rank: rk,
        code,
        name,
        delta: 0,
        tag: plates[0] || "选股宝异动",
        metric: board || (r[iUp] ? "涨停" : "盘中异动"),
        board,
        reason: desc || (plates.length ? plates.slice(0, 3).join(" / ") : "盘中异动催化"),
        pct,
        px,
        amtYi: null
      });
      if (out.length >= 30) break;
    }
    return out.length ? out : null;
  }

  async function loadCloudSnapshot() {
    const d = await fetchJsonSafe(`./data/hot_ranks.json?t=${Math.floor(Date.now() / 60000)}`, {}, 5000);
    if (!d?.platforms) return;
    HR.snapUpdatedShort = d.updatedShort || (d.updatedAt ? String(d.updatedAt).slice(5, 16) : "");
    for (const p of PLATFORMS) {
      const arr = d.platforms[p.id];
      if (Array.isArray(arr) && arr.length) {
        if (!HR.data[p.id]?.length) {
          HR.data[p.id] = arr;
          HR.mode[p.id] = "snap";
          HR.updatedAt[p.id] = HR.snapUpdatedShort;
        }
      }
    }
  }

  function getVisiblePlatforms() {
    if (HR.preset === "core4") return PLATFORMS.filter((p) => p.core);
    if (HR.preset === "live5") return PLATFORMS.filter((p) => p.direct);
    return PLATFORMS;
  }

  // Enrich stock item with live Tencent quote + today's LongMai limit-up/fanbao status
  function getStockPoolMap() {
    const map = new Map();
    // Rankings are current, so never decorate them with a historical review day's board counts.
    const state = getLM()?.ST;
    if (state?.selectedYmd && state.selectedYmd !== state.latestYmd) return map;
    const list = getLM()?.ST?.unifiedStocks || [];
    for (const s of list) {
      if (s?.code) map.set(s.code, s);
    }
    return map;
  }

  function resolveQuote(item) {
    const q = HR.quotes.get(item.code);
    const name = q?.name || item.name || item.code;
    const px = Number.isFinite(q?.px) && q.px > 0 ? q.px : (Number.isFinite(item.px) ? item.px : null);
    const pct = Number.isFinite(q?.pct) ? q.pct : (Number.isFinite(item.pct) ? item.pct : null);
    const amtYi = Number.isFinite(q?.amtYi) && q.amtYi > 0 ? q.amtYi : (Number.isFinite(item.amtYi) ? item.amtYi : null);
    return { name, px, pct, amtYi };
  }

  // Compute Weighted Multi-Platform Consensus TOP 10 & Resonance Map
  function computeConsensus(activePlatforms) {
    const agg = new Map();
    for (const p of activePlatforms) {
      const list = HR.data[p.id] || [];
      const seen = new Set();
      for (const it of list) {
        if (!/^\d{6}$/.test(it?.code) || seen.has(it.code)) continue;
        seen.add(it.code);
        let rec = agg.get(it.code);
        const q = resolveQuote(it);
        if (!rec) {
          rec = {
            code: it.code,
            name: q.name,
            px: q.px,
            pct: q.pct,
            amtYi: q.amtYi,
            score: 0,
            hits: []
          };
          agg.set(it.code, rec);
        } else {
          if (rec.name === rec.code && q.name && q.name !== rec.code) rec.name = q.name;
          if (rec.px == null && q.px != null) rec.px = q.px;
          if (rec.pct == null && q.pct != null) rec.pct = q.pct;
        }
        const rk = Math.max(1, Math.min(30, Number(it.rank) || 30));
        rec.score += p.weight * (32 - rk);
        rec.hits.push({ platId: p.id, short: p.short, rank: rk });
      }
    }

    const resCountMap = new Map();
    const allArr = [];
    for (const rec of agg.values()) {
      rec.hits.sort((a, b) => a.rank - b.rank);
      rec.platCount = rec.hits.length;
      rec.score += (rec.platCount - 1) * 26;
      rec.bestRank = rec.hits[0]?.rank || 99;
      resCountMap.set(rec.code, rec.platCount);
      allArr.push(rec);
    }

    allArr.sort((a, b) => (b.score - a.score) || (b.platCount - a.platCount) || (a.bestRank - b.bestRank));
    return {
      top10: allArr.slice(0, 10),
      resCountMap,
      activeCount: activePlatforms.filter((p) => (HR.data[p.id]?.length || 0) > 0).length
    };
  }

  function updateSidebarSub(top10, activeCount) {
    const sub = document.getElementById("tabSub05");
    if (!sub) return;
    if (top10.length) {
      sub.textContent = `${activeCount}平台聚合 · ${top10[0].name}#1`;
    } else {
      sub.textContent = "8平台聚合 · 东财/同花顺/淘股吧";
    }
  }

  function render() {
    const root = document.getElementById("hotRadarRoot");
    if (!root) return;

    const activePlatforms = getVisiblePlatforms();
    const { top10, resCountMap, activeCount } = computeConsensus(activePlatforms);
    const poolMap = getStockPoolMap();
    const isStar = (code) => !!getLM()?.isWatchlisted?.(code);
    const qTerm = HR.query.trim().toLowerCase();
    const filtersOpen = root.querySelector(".rank-filters")?.open || false;
    const ruleOpen = root.querySelector(".consensus-notes")?.open || false;
    const search = root.querySelector("#hrSearchInp");
    const selection = search && search === document.activeElement ? [search.selectionStart, search.selectionEnd] : null;
    const sourceScroll = root.querySelector(".source-tabs")?.scrollLeft || 0;
    if (!activePlatforms.some(platform => platform.id === HR.source)) HR.source = activePlatforms[0]?.id;
    const isDark = document.documentElement.classList.contains("dark");
    const oldList = root.querySelector(".hr-col.current-source .hr-col-list");
    const sourceListScroll = oldList?.scrollTop || 0;

    updateSidebarSub(top10, activeCount);

    const leaders = HR.showAllConsensus ? top10 : top10.slice(0, 4);
    const liveCount = activePlatforms.filter(platform => HR.mode[platform.id] === "live").length;
    const headerCells = activePlatforms.map(p => `<th class="rank-matrix" scope="col">${p.short}</th>`).join("");
    const consensusRows = leaders.map((stock, index) => {
      const hits = stock.hits.map(hit => `${hit.short} #${hit.rank}`).join(" · ");
      const ranks = activePlatforms.map(p => {
        const hit = stock.hits.find(h => h.platId === p.id);
        const missing = HR.data[p.id]?.length ? "未上榜" : "暂无榜单";
        const hint = p.name + (hit ? " 第 " + hit.rank + " 名" : " " + missing);
        const tone = hit ? hit.rank <= 3 ? "first" : hit.rank <= 10 ? "high" : "other" : "none";
        return `<td class="rank-matrix"><span class="rank-hit ${tone}" title="${hint}" aria-label="${hint}">${hit ? hit.rank : HR.data[p.id]?.length ? "—" : "暂缺"}</span></td>`;
      }).join("");
      const change = pctBadgeCls(stock.pct, poolMap.get(stock.code), stock.code);
      return `<tr data-open-code="${stock.code}" data-hr-sync="${stock.code}">
        <td class="rank-place">${index + 1}</td>
        <th scope="row"><button type="button" class="rank-name">${esc(stock.name)}</button><small>${stock.code}</small></th>
        <td class="rank-hits" title="${esc(hits)}">${stock.platCount} 榜<small>${stock.hits[0].short} #${stock.bestRank}</small></td>
        ${ranks}
        <td class="rank-quote"><b class="rank-change ${change}">${fmtPct(stock.pct)}</b><small>${stock.px != null ? stock.px.toFixed(2) : "—"}</small></td>
      </tr>`;
    }).join("");

    // 2. Platform Matrix HTML (4-Column Signature Cards)
    const colsHtml = activePlatforms.map((p) => {
      const rawList = HR.data[p.id] || [];
      const isLive = HR.mode[p.id] === "live";
      const isCompact = !!HR.compactCols[p.id];
      const filtered = rawList.filter((it) => {
        const q = resolveQuote(it);
        const st = poolMap.get(it.code);
        if (HR.filter === "multi" && (resCountMap.get(it.code) || 0) < 2) return false;
        if (HR.filter === "zt" && pctBadgeCls(q.pct, st, it.code) !== "zt" && !st?.isZT) return false;
        if (HR.filter === "fb" && !(st?.isFanbao || st?.isMultiBoard || /天\d+板/.test(it.board || ""))) return false;
        if (qTerm) {
          const hay = `${q.name} ${it.code} ${it.tag || ""} ${it.reason || ""} ${it.board || ""}`.toLowerCase();
          if (!hay.includes(qTerm)) return false;
        }
        return true;
      });

      const statusLabel = isLive ? "实时" : "快照";
      const statusTitle = isLive
        ? (p.id === "baidu" ? "浏览器 JSONP 直连实时榜单" : "浏览器直连官方实时 API")
        : "云端定时快照 + 浏览器实时行情补齐";
      const rankTime = HR.updatedAt[p.id];
      const rankStamp = rankTime ? `榜单 ${rankTime}` : "榜单时间待补齐";
      const quoteStamp = HR.lastSyncStr ? `上次请求 ${HR.lastSyncStr}` : "行情同步中";
      const subText = rankStamp + " · " + quoteStamp;

      const rowsHtml = filtered.length
        ? filtered.map((it) => {
            const q = resolveQuote(it);
            const st = poolMap.get(it.code);
            const resCnt = resCountMap.get(it.code) || 1;
            const rkCls = it.rank === 1 ? "r1" : it.rank === 2 ? "r2" : it.rank === 3 ? "r3" : "";
            const top3Cls = it.rank <= 3 ? "top3-row" : "";
            const deltaHtml = it.delta >= 10
              ? `<span class="hr-delta surge" title="排名大幅跃升">▲+${it.delta}</span>`
              : it.delta > 0
                ? `<span class="hr-delta up" title="排名上升">▲+${it.delta}</span>`
                : (it.delta < 0 ? `<span class="hr-delta dn" title="排名回落">▼${it.delta}</span>` : "");

            let boardHtml = "";
            if (st?.isFanbao && st.boardBadge) {
              boardHtml = `<span class="hr-board-pill fb">${esc(st.boardBadge)}</span>`;
            } else if (st?.isZT && st.lbc >= 2) {
              boardHtml = `<span class="hr-board-pill lb">${st.lbc}连板</span>`;
            } else if (st?.isMultiBoard && st.boardBadge) {
              boardHtml = `<span class="hr-board-pill fb">${esc(st.boardBadge)}</span>`;
            } else if (st?.isZT) {
              boardHtml = `<span class="hr-board-pill b1">首板</span>`;
            } else if (it.board) {
              boardHtml = `<span class="hr-board-pill fb">${esc(it.board)}</span>`;
            }

            let resHtml = "";
            if (resCnt >= 6) {
              resHtml = `<span class="hr-res-cnt king" title="全网 ${resCnt} 个平台同步霸榜">${resCnt}榜同现</span>`;
            } else if (resCnt >= 4) {
              resHtml = `<span class="hr-res-cnt strong" title="全网 ${resCnt} 个平台强共振">${resCnt}榜共振</span>`;
            } else if (resCnt >= 2) {
              resHtml = `<span class="hr-res-cnt mid" title="跨 ${resCnt} 平台上榜">${resCnt}榜共振</span>`;
            }

            const metricTxt = (p.id === "em" && q.amtYi > 0)
              ? `${q.amtYi.toFixed(1)}亿`
              : (it.metric || (q.amtYi > 0 ? `${q.amtYi.toFixed(1)}亿` : ""));

            const starred = isStar(it.code);
            const pCls = pctBadgeCls(q.pct, st, it.code);
            return `
              <div class="hr-row ${top3Cls}" data-open-code="${it.code}" data-hr-sync="${it.code}" title="悬停全网联动高亮 · 点击打开 ${esc(q.name)} (${it.code}) 完整日K与分时图">
                <span class="hr-rk ${rkCls}">${it.rank}</span>
                <div class="hr-row-mid">
                  <div class="hr-row-top">
                    <button type="button" class="hr-stk-name rank-stock-button">${esc(q.name)}</button>
                    ${deltaHtml}
                    ${boardHtml}
                  </div>
                  <div class="hr-row-meta">
                    <span class="hr-stk-code">${it.code}</span>
                    ${it.tag && it.tag !== "东方财富人气" ? `<span class="hr-tag-pill">${esc(it.tag)}</span>` : ""}
                    ${metricTxt ? `<span class="hr-metric">${esc(metricTxt)}</span>` : ""}
                    ${resHtml}
                  </div>
                  ${it.reason && !/^(?:同花顺人气热度\s*[\d,.]+|东方财富人气第\d+名)$/.test(it.reason) ? `<div class="hr-reason">${esc(it.reason)}</div>` : ""}
                </div>
                <div class="hr-row-right">
                  <button class="hr-row-star ${starred ? "starred" : ""}" data-star-code="${it.code}" type="button" title="${starred ? "移出自选盯盘" : "加入自选盯盘"}">${starred ? "★" : "☆"}</button>
                  <span class="hr-row-pct ${pCls}">${fmtPct(q.pct)}</span>
                  ${q.px != null ? `<span class="hr-row-px">${q.px.toFixed(2)}</span>` : ""}
                </div>
              </div>
            `;
          }).join("")
        : `<div class="hr-empty">${HR.loading ? "正在拉取实时人气榜单…" : "当前筛选条件下无匹配标的"}</div>`;

      return `
        <article class="hr-col ${isCompact ? "compact" : ""} ${p.id === HR.source ? "current-source" : ""}" data-plat="${p.id}" id="hrCol-${p.id}">
          <div class="hr-col-head">
            <div class="hr-col-head-top">
              <div class="hr-col-brand">
                <span class="hr-mono-ico">${p.mono}</span>
                <div class="hr-col-title-wrap">
                  <span class="hr-col-name">${p.name}</span>
                  <span class="hr-col-tag">${p.badge}</span>
                  <span class="hr-col-status ${isLive ? "live" : "snap"}" title="${esc(statusTitle + " · " + (isLive ? p.descLive : p.descSnap))}">${statusLabel}</span>
                </div>
              </div>
              <div class="hr-col-actions">
                <button class="hr-col-btn ${isCompact ? "on" : ""}" data-hr-compact="${p.id}" type="button" title="${isCompact ? "切换详细模式（显示概念原因）" : "切换紧凑列表模式"}">☷</button>
                <button class="hr-col-btn" data-hr-refresh-one="${p.id}" type="button" title="单独刷新 ${p.name}">↻</button>
              </div>
            </div>
            <div class="hr-col-sub">${esc(subText)}</div>
          </div>
          <div class="hr-col-list">${rowsHtml}</div>
        </article>
      `;
    }).join("");

    const sources = activePlatforms.map(platform =>
      `<button type="button" class="source-tab" data-hr-jump-plat="${platform.id}" aria-pressed="${platform.id === HR.source}" aria-controls="hrCol-${platform.id}">${platform.short}</button>`
    ).join("");
    const options = [["all","全部"],["multi","多榜同现"],["zt","涨停 / 连板"],["fb","反包 / 多板"]];
    const filterName = options.find(([id]) => id === HR.filter)?.[1];
    root.innerHTML = `
      <div class="hr-wrap">
        <section class="consensus" aria-labelledby="consensusTitle">
          <div class="module-heading"><h2 class="module-title" id="consensusTitle">跨榜人气</h2><small>实时 ${liveCount} 榜　快照 ${activeCount-liveCount} 榜${activeCount < activePlatforms.length ? "　待补 "+(activePlatforms.length-activeCount)+" 榜" : ""}</small></div>
          <details class="consensus-notes" ${ruleOpen ? "open" : ""}>
            <summary>榜单口径　·　最新可用数据，独立于复盘日期</summary>
            <p>每榜得分为权重乘以（32 − 名次），每多上一个榜加 26 分。每榜取前 30 名。横线表示未入榜，暂缺表示没有该榜数据。各榜的北京时间与更新方式见下方。</p>
            <p>${activePlatforms.map(p => p.short + " " + p.weight.toFixed(2)).join("　")}</p>
          </details>
          <table class="consensus-table">
            <thead><tr><th scope="col">排名</th><th scope="col">股票</th><th scope="col">上榜</th>${headerCells}<th scope="col">涨跌 / 现价</th></tr></thead>
            <tbody>${consensusRows || `<tr><td colspan="${4 + activePlatforms.length}">${HR.loading ? "正在读取榜单…" : "暂无榜单数据"}</td></tr>`}</tbody>
          </table>
          ${top10.length > 4 ? `<button type="button" class="rank-expand" data-hr-expand aria-expanded="${HR.showAllConsensus}">${HR.showAllConsensus ? "收起排名" : "查看全部 " + top10.length + " 只"}</button>` : ""}
        </section>
        <section class="source-rankings" aria-labelledby="sourceRankTitle">
          <div class="module-heading"><h2 class="module-title" id="sourceRankTitle">分平台排行</h2>
            <button class="text-action" data-hr-refresh-all="1" type="button">${HR.loading ? "同步中…" : "刷新"}</button>
          </div>
          <div class="source-tabs" role="group" aria-label="榜单来源">${sources}</div>
          <details class="rank-filters" ${filtersOpen ? "open" : ""}>
            <summary>榜单筛选 <small>${esc(filterName)}${qTerm ? " · " + esc(HR.query) : ""}</small></summary>
            <div class="rank-filter-body">
              <div class="hr-seg">
                <button class="hr-seg-btn ${HR.preset === "all" ? "active" : ""}" data-hr-preset="all" type="button">全部 8 榜</button>
                <button class="hr-seg-btn ${HR.preset === "core4" ? "active" : ""}" data-hr-preset="core4" type="button">核心 4 榜</button>
                <button class="hr-seg-btn ${HR.preset === "live5" ? "active" : ""}" data-hr-preset="live5" type="button">直连 5 榜</button>
              </div>
              <div class="rank-filter-options">${options.map(([id,label]) => `<button class="hr-filter-pill ${id === HR.filter ? "active" : ""}" data-hr-filter="${id}" type="button">${label}</button>`).join("")}</div>
              <input class="hr-search" id="hrSearchInp" type="search" value="${esc(HR.query)}" aria-label="筛选平台股票" placeholder="股票名称、代码或概念">
              <button class="text-action" data-hr-theme="1" type="button">${isDark ? "浅色显示" : "深色显示"}</button>
              ${HR.lastSyncStr ? `<small>上次同步 ${esc(HR.lastSyncStr)}</small>` : ""}
            </div>
          </details>
          <div class="hr-grid">${colsHtml}</div>
        </section>
      </div>`;
    root.querySelector(".source-tabs").scrollLeft = sourceScroll;
    const list = root.querySelector(".hr-col.current-source .hr-col-list");
    if (list) list.scrollTop = sourceListScroll;
    if (selection) {
      const input = root.querySelector("#hrSearchInp");
      input.focus({ preventScroll: true });
      input.setSelectionRange(...selection);
    }
  }

  async function refreshSingle(platId) {
    const hm = nowHm();
    let fresh = null;
    if (platId === "em") fresh = await fetchLiveEM();
    else if (platId === "ths") fresh = await fetchLiveTHS("normal", "day");
    else if (platId === "ths_soar") fresh = await fetchLiveTHS("skyrocket", "hour");
    else if (platId === "baidu") fresh = await fetchLiveBaidu();
    else if (platId === "xgb") fresh = await fetchLiveXGB();
    else await loadCloudSnapshot();

    if (fresh && fresh.length) {
      HR.data[platId] = fresh;
      HR.mode[platId] = "live";
      HR.updatedAt[platId] = hm;
    }
    const codes = (HR.data[platId] || []).map((x) => x.code);
    await fetchTencentBatch(codes);
    HR.lastSyncStr = nowHm();
    render();
  }

  async function refreshAll(force = false) {
    if (HR.loading && !force) return;
    HR.loading = true;
    render();

    // 1. Instant seed from cloud snapshot so all 8 boards appear in <50ms!
    await loadCloudSnapshot();
    render();

    // 2. Fire all 5 zero-CORS live browser APIs in parallel
    const hm = nowHm();
    const [em, ths, thsSoar, baidu, xgb] = await Promise.all([
      fetchLiveEM(),
      fetchLiveTHS("normal", "day"),
      fetchLiveTHS("skyrocket", "hour"),
      fetchLiveBaidu(),
      fetchLiveXGB()
    ]);

    const applyLive = (id, arr) => {
      if (Array.isArray(arr) && arr.length) {
        HR.data[id] = arr;
        HR.mode[id] = "live";
        HR.updatedAt[id] = hm;
      }
    };
    applyLive("em", em);
    applyLive("ths", ths);
    applyLive("ths_soar", thsSoar);
    applyLive("baidu", baidu);
    applyLive("xgb", xgb);

    // 3. Hydrate ALL unique stocks across all 8 platforms with real-time Tencent quotes!
    const allCodes = [];
    for (const p of PLATFORMS) {
      (HR.data[p.id] || []).forEach((it) => { if (it?.code) allCodes.push(it.code); });
    }
    await fetchTencentBatch(allCodes);

    HR.loading = false;
    HR.lastSyncStr = nowHm();
    render();
  }

  function bindOnce() {
    const root = document.getElementById("hotRadarRoot");
    if (!root || root._hrBound) return;
    root._hrBound = true;

    let activeSyncCode = "";
    const setSyncHighlight = (code) => {
      if (code === activeSyncCode) return;
      if (activeSyncCode) {
        root.querySelectorAll(".hr-hl").forEach((el) => el.classList.remove("hr-hl"));
      }
      activeSyncCode = code || "";
      if (activeSyncCode) {
        root.querySelectorAll(`[data-hr-sync="${activeSyncCode}"]`).forEach((el) => el.classList.add("hr-hl"));
      }
    };

    root.addEventListener("mouseover", (e) => {
      const node = e.target.closest("[data-hr-sync]");
      setSyncHighlight(node ? node.dataset.hrSync : "");
    });
    root.addEventListener("mouseleave", () => setSyncHighlight(""));

    root.addEventListener("click", (e) => {
      if (e.target.closest("[data-hr-expand]")) {
        HR.showAllConsensus = !HR.showAllConsensus;
        render();
        root.querySelector("[data-hr-expand]")?.focus({preventScroll: true});
        return;
      }
      const preset = e.target.closest("[data-hr-preset]");
      if (preset) {
        HR.preset = preset.dataset.hrPreset;
        render();
        return;
      }
      const flt = e.target.closest("[data-hr-filter]");
      if (flt) {
        HR.filter = flt.dataset.hrFilter;
        render();
        return;
      }
      const jumpPlat = e.target.closest("[data-hr-jump-plat]");
      if (jumpPlat) {
        HR.source = jumpPlat.dataset.hrJumpPlat;
        root.querySelectorAll(".source-tab").forEach(button => {
          button.setAttribute("aria-pressed", String(button === jumpPlat));
        });
        root.querySelectorAll(".hr-col").forEach(col => col.classList.toggle("current-source", col.dataset.plat === HR.source));
        if (!matchMedia("(max-width: 768px)").matches) {
          document.getElementById(`hrCol-${HR.source}`)?.scrollIntoView({block: "nearest"});
        }
        return;
      }
      const themeBtn = e.target.closest("[data-hr-theme]");
      if (themeBtn) {
        document.getElementById("btnTheme")?.click();
        setTimeout(render, 40);
        return;
      }
      const cmp = e.target.closest("[data-hr-compact]");
      if (cmp) {
        e.stopPropagation();
        const id = cmp.dataset.hrCompact;
        HR.compactCols[id] = !HR.compactCols[id];
        render();
        return;
      }
      const refOne = e.target.closest("[data-hr-refresh-one]");
      if (refOne) {
        e.stopPropagation();
        refreshSingle(refOne.dataset.hrRefreshOne);
        return;
      }
      const refAll = e.target.closest("[data-hr-refresh-all]");
      if (refAll) {
        refreshAll(true);
        return;
      }
    });

    root.addEventListener("input", (e) => {
      if (e.target && e.target.id === "hrSearchInp") {
        HR.query = e.target.value || "";
        render();
      }
    });
  }

  function onTabActivated(tabId) {
    if (tabId !== "p05") return;
    bindOnce();
    if (!HR.mounted) {
      HR.mounted = true;
      refreshAll(true);
    } else {
      render();
    }
  }

  // Re-sync star buttons when user toggles watchlist anywhere
  document.addEventListener("click", (e) => {
    if (e.target.closest("[data-star-code]") && HR.mounted && getLM()?.ST?.activeTab === "p05") {
      setTimeout(render, 40);
    }
  });

  // Lightly seed sidebar subtitle after boot without blocking initial render
  window.addEventListener("load", () => {
    setTimeout(async () => {
      if (HR.mounted) return;
      await loadCloudSnapshot();
      const { top10, activeCount } = computeConsensus(PLATFORMS);
      updateSidebarSub(top10, activeCount);
    }, 2200);
  });

  function getMeta(code) {
    const c = cleanCode(code);
    if (!c) return null;
    const q = HR.quotes.get(c);
    let name = q?.name || "";
    let tag = "";
    let px = q?.px || 0;
    let pct = Number.isFinite(q?.pct) ? q.pct : null;
    let platCount = 0;
    for (const p of PLATFORMS) {
      const hit = (HR.data[p.id] || []).find((x) => x.code === c);
      if (hit) {
        platCount++;
        if (!name && hit.name) name = hit.name;
        if (!tag && hit.tag && !hit.tag.includes("人气") && !hit.tag.includes("热股")) tag = hit.tag;
        if (!px && hit.px) px = hit.px;
        if (pct == null && Number.isFinite(hit.pct)) pct = hit.pct;
      }
    }
    if (!name && !platCount) return null;
    return {
      name: name || c,
      sector: tag || "全网人气热股",
      px,
      pct,
      role: platCount >= 2 ? `🔥 ${platCount}平台人气共振` : "🔥 全网人气热股"
    };
  }

  window.LongMaiHotRadar = {
    onTabActivated,
    refreshAll,
    render,
    getMeta,
    state: HR
  };
})();
