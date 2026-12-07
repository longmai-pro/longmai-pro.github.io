/**
 * ============================================================================
 * 龙脉 LongMai v26.0 · 免费 Cloudflare Worker 美股 24h 夜盘 × 盘前 × 盘后实时网关
 * · Cloudflare 永久免费额度：100,000 次请求/天（个人看盘完全免费）
 * · 支持 2 种模式：
 *   1) /?mode=sina&syms=gb_nvda,gb_qqq,gb_spy
 *      -> 实时常规盘 + 盘前/盘后 + 24h 夜盘全字段（夜盘最新/最高/最低/成交量/成交额/精准夜盘VWAP）
 *   2) /?mode=yahoo&sym=NVDA&interval=1m&range=2d
 *      -> 含盘前/盘后 (includePrePost=true) 完整 1分/5分/15分/30分/60分 曲线
 * · 部署：登录 dash.cloudflare.com -> Workers & Pages -> Create -> 粘贴本文件 -> Deploy
 * ============================================================================
 */
export default {
  async fetch(request) {
    const cors = {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
      "Cache-Control": "no-store"
    };
    if (request.method === "OPTIONS") return new Response(null, { headers: cors });

    const url = new URL(request.url);
    const mode = url.searchParams.get("mode") || "ping";

    try {
      if (mode === "ping") {
        return new Response(JSON.stringify({ ok: true, service: "longmai-us-gateway", ver: "26.0", ts: Date.now() }), {
          headers: { ...cors, "Content-Type": "application/json; charset=utf-8" }
        });
      }

      if (mode === "sina") {
        const syms = (url.searchParams.get("syms") || "gb_nvda").replace(/[^a-zA-Z0-9_.,$-]/g, "");
        const r = await fetch(`https://hq.sinajs.cn/list=${syms}`, {
          headers: { "Referer": "https://finance.sina.com.cn", "User-Agent": "Mozilla/5.0" }
        });
        const buf = await r.arrayBuffer();
        const text = new TextDecoder("gb18030").decode(buf);
        const out = {};
        for (const m of text.matchAll(/hq_str_([a-zA-Z0-9_.$]+)="([^"]*)";/g)) {
          const f = m[2].split(",");
          if (f.length < 26) continue;
          const px = parseFloat(f[1]) || 0;
          const nightHigh = parseFloat(f[31]) || 0;
          const nightLow = parseFloat(f[32]) || 0;
          const nightAmt = parseFloat(f[33]) || 0;
          const nightPx = parseFloat(f[34]) || 0;
          const nightPrev = parseFloat(f[35]) || px;
          const nightVol = parseFloat(f[36]) || 0;
          const nightTs = parseInt(f[37], 10) || 0;
          const nightPct = (nightPx > 0 && nightPrev > 0) ? +(((nightPx / nightPrev) - 1) * 100).toFixed(2) : 0;
          const nightVwap = (nightAmt > 0 && nightVol > 0) ? +(nightAmt / nightVol).toFixed(4) : 0;

          out[m[1]] = {
            name: f[0],
            px,
            pct: parseFloat(f[2]) || 0,
            time: f[3] || "",
            chg: parseFloat(f[4]) || 0,
            o: parseFloat(f[5]) || 0,
            h: parseFloat(f[6]) || 0,
            l: parseFloat(f[7]) || 0,
            vol: parseFloat(f[10]) || 0,
            prev: parseFloat(f[26]) || 0,
            // 盘前 / 盘后 / 实时盘外字段
            extPx: parseFloat(f[21]) || 0,
            extPct: parseFloat(f[22]) || 0,
            extChg: parseFloat(f[23]) || 0,
            extTime: f[24] || "",
            regTime: f[25] || "",
            // 24h 夜盘全字段 (Blue Ocean / 美东 20:00–04:00)
            nightPx,
            nightPct,
            nightHigh,
            nightLow,
            nightVol,
            nightAmt,
            nightVwap,
            nightTs,
            extVol: nightVol || (parseFloat(f[27]) || 0)
          };
        }
        return new Response(JSON.stringify({ ok: true, data: out, ts: Date.now() }), {
          headers: { ...cors, "Content-Type": "application/json; charset=utf-8" }
        });
      }

      if (mode === "yahoo") {
        const sym = encodeURIComponent(url.searchParams.get("sym") || "NVDA");
        const interval = (url.searchParams.get("interval") || "1m").replace(/[^a-z0-9]/gi, "");
        const range = (url.searchParams.get("range") || "2d").replace(/[^a-z0-9]/gi, "");
        const r = await fetch(
          `https://query1.finance.yahoo.com/v8/finance/chart/${sym}?interval=${interval}&range=${range}&includePrePost=true`,
          { headers: { "User-Agent": "Mozilla/5.0" } }
        );
        const body = await r.text();
        return new Response(body, { status: r.status, headers: { ...cors, "Content-Type": "application/json; charset=utf-8" } });
      }

      return new Response(JSON.stringify({ ok: false, error: "unknown mode" }), { status: 400, headers: cors });
    } catch (err) {
      return new Response(JSON.stringify({ ok: false, error: String(err) }), { status: 500, headers: cors });
    }
  }
};
