const test = require("node:test");
const assert = require("node:assert/strict");
const {read,complete} = require("../js/ladder-history");
const archive = require("../data/daily_history.json");
const sample = {maxB:5, topName:"甲", ztTotal:2, dtTotal:1, blowRate:13, emoScore:42, topList:["甲(5B)","甲(5B)","乙(4B)"]};
const ladder = [{n:"甲",c:"000001",lbc:5},{n:"乙",c:"000002",lbc:4}];

test("历史摘要去重，只有真实代码齐全才允许推断断板", () => {
  const parsed = read(sample);
  assert.deepEqual(parsed.leaders,[{n:"甲",lbc:5},{n:"乙",lbc:4}]);
  assert.equal(complete(parsed),false);
  assert.deepEqual(parsed.uniqPool,[]);
  assert.equal(complete(read({...sample,ladder})),true);
  assert.equal(complete(read({...sample,ladder:ladder.slice(0,1)})),false);
  assert.equal(complete(read({...sample,ladder:[ladder[0],ladder[0]]})),false);
});
test("缺失统计值不补零，异常名称不写入页面", () => {
  assert.equal(read({...sample,emoScore:null}),null);
  assert.equal(read({...sample,topName:"<a>",topList:["<a>(5B)"]}).leaders.length,0);
  assert.equal(read(null),null);
});
test("最近 20 个交易日可从归档恢复情绪和最高板", () => {
  for (const day of Object.keys(archive).sort().slice(-20)) {
    const row=read(archive[day]);
    assert.ok(row,day);
    assert.equal(row.emoScore,archive[day].emoScore,day);
    assert.ok(row.maxB===0 || (row.leaders || row.uniqPool).some(s=>s.lbc===row.maxB),day);
  }
});
