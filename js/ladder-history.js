// The ladder can render a daily summary while requesting detailed stock pools.
// A summary has no security IDs and must never enter the market's dayCache.
(function (root) {
  "use strict";
  const safeLabel = v => typeof v === "string" && v.trim() && !/[<>"'&]/.test(v);
  const count = n => Number.isInteger(n) && n >= 0;
  function read(archive) {
    if (!archive) return null;
    const { topList, topName, maxB, ztTotal, dtTotal, blowRate, emoScore, ladder } = archive;
    if (![maxB, ztTotal, dtTotal].every(count) ||
        ![blowRate, emoScore].every(n => Number.isFinite(n) && n >= 0 && n <= 100)) return null;
    const base = { maxB, blowRate, emoScore, topName: safeLabel(topName) ? topName : "—",
      zt: {total:ztTotal}, dt: {total:dtTotal}, archived:true };
    if (Array.isArray(ladder) && ladder.length && ladder.length === ztTotal &&
        ladder.every(s => s && /^\d{6}$/.test(s.c) && safeLabel(s.n) &&
          (!s.hybk || safeLabel(s.hybk)) && count(s.lbc) && s.lbc > 0 && s.lbc <= maxB) &&
        ladder.some(s => s.lbc === maxB) && new Set(ladder.map(s => s.c)).size === ladder.length) {
      return {...base, uniqPool:ladder};
    }
    const names = new Map();
    for (const item of Array.isArray(topList) ? topList : []) {
      const match = /^(.+)\((\d+)B\)$/.exec(item);
      if (!match || !safeLabel(match[1]) || +match[2] < 1 || +match[2] > maxB) continue;
      names.set(match[1], Math.max(names.get(match[1]) || 0, +match[2]));
    }
    if (maxB && ![...names.values()].includes(maxB) && safeLabel(topName) && topName !== "-") {
      names.set(topName, maxB);
    }
    return {...base, summaryOnly:true, uniqPool:[], leaders:[...names].map(([n,lbc]) => ({n,lbc}))};
  }
  function complete(entry) {
    return !!entry && !entry.summaryOnly && entry.uniqPool.length === entry.zt.total;
  }
  const api = {read, complete};
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.LongMaiLadder = api;
})(globalThis);
