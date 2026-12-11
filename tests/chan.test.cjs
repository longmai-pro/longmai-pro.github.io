// Run with node --test tests/chan.test.cjs. All prices are synthetic fixtures.
const { test } = require("node:test");
const assert = require("node:assert/strict");
global.window = {};
require("../js/chan-indicators.js");
require("../js/chan-engine.js");
const { analyze, pricePrecision } = window.LongMaiChanEngine;

function sample(values) {
  return values.map((c, i) => ({
    t: new Date(Date.UTC(2025, 0, i+1)).toISOString().slice(0,10),
    o:c-.02, h:c+.021, l:c-.024, c, v:100
  }));
}

test("price precision for Shanghai and Shenzhen funds, equities and indexes", () => {
  for (const s of ["588170","510300","159915"]) assert.equal(pricePrecision(s),3);
  for (const s of ["MU","SNDK","000001","600519"]) assert.equal(pricePrecision(s),2);
  assert.equal(pricePrecision("588170",true),2);
});

test("a pivot needs its right-hand bar and records a distinct confirmation", () => {
  const bars = sample([1,2,3,2,1,2]);
  for (const code of ["588170","MU"]) {
    const data = n => analyze(bars.slice(0,n), {code}).fractals;
    assert.equal(data(3).length,0);
    const top = data(4)[0];
    assert.deepEqual([top.type,top.rawIdx,top.confirmRaw],["top",2,3]);
    assert.equal(data(5).length,1);
    const bottom = data(6)[1];
    assert.deepEqual([bottom.type,bottom.rawIdx,bottom.confirmRaw],["bot",4,5]);
    assert.ok(bottom.detail.includes(code==="MU"?"0.98":"0.976"));
  }
});

test("an included bar extends the right interval without moving its first close", () => {
  const bars = sample([1,2,3,2]);
  bars.push({...bars.at(-1), t:"2025-01-05", h:2.01, l:1.99, o:2});
  const {fractals,merged} = analyze(bars);
  const proof = merged[fractals[0].mIdx+1];
  assert.deepEqual([proof.rawStart,proof.rawEnd],[3,4]);
});

test("no analysis prefix points to a later pivot, stroke or centre", () => {
  const bars = sample(Array.from({length:140},(_,i)=>9+Math.sin(i/2)+Math.cos(i/10)));
  const original = JSON.stringify(bars);
  for(let n=1; n<=bars.length; n++){
    const result=analyze(bars.slice(0,n), {code:"MU",tf:"m5"});
    for(const f of result.fractals) assert.ok(f.rawIdx < f.confirmRaw && f.confirmRaw < n);
    for(const part of [...result.strokes,...result.hubs]) assert.ok(part.startRaw <= part.endRaw && part.endRaw < n);
  }
  assert.equal(JSON.stringify(bars),original);
});
