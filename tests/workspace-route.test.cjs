// Exercise the public URL contract without a live quote service or a browser.
const {test} = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const source = fs.readFileSync(require.resolve('../js/workspace-route.js'),'utf8');

function visit(query) {
  const location = new URL('https://example.test/'+query);
  const calls = [];
  function update(state,title,url) { this.state=state; location.href=url.href; }
  const history = {pushState:update,replaceState:update};
  const document = {getElementById:()=>({addEventListener(){}})};
  const LM = {ST:{followLatest:true}, switchTab(tab){this.ST.activeTab=tab}};
  const record = (...args)=>calls.push(args);
  const window = {
    LM,addEventListener(){},
    LongMaiCycle:{fullDate:d=>d.slice(0,4)+'-'+d.slice(4,6)+'-'+d.slice(6)},
    LongMaiTimingStudio:{loadStock:record},
    LongMaiChanStudio:{DEFAULT_INDICES:[],TF_LIST:[{id:'day'}],loadStock:record},
    LongMaiUSStudio:{timeframes:['day'],loadTicker:record}
  };
  vm.runInNewContext(source,{URL,URLSearchParams,location,history,window,document});
  return {location,calls,route:window.LongMaiWorkspace};
}

test('timing preserves the journal date independently of the overview',()=>{
  const {route,location}=visit('?tab=timing&date=20261211');
  route.recordInstrument('p07','588170','D',false,'20261016');
  assert.equal(location.searchParams.get('review'),'20261016');
  assert.equal(location.searchParams.get('date'),'20261211');
  assert.deepEqual(visit(location.search).calls,[['588170','',false,'20261016','D']]);
  route.recordInstrument('p07','588170','D',false,'');
  assert.deepEqual(visit(location.search).calls,[['588170','',false,'','D']]);
});

test('mainland index identity and US index symbols survive a reload',()=>{
  const date='20261016';
  assert.deepEqual(visit('?tab=chan&symbol=000001&index=1&review='+date).calls,
      [['000001','',true,'day',false,date]]);
  assert.deepEqual(visit('?tab=us&symbol=.ixic&review='+date).calls,
      [['.IXIC','day',false,date]]);
});

test('invalid chart dates are rejected and switching tabs releases the prior symbol',()=>{
  const {route,calls,location}=visit('?tab=us&symbol=MU&review=20260231');
  assert.deepEqual(calls,[['MU','day',false,'']]);
  route.recordTab('p03');
  assert.equal(location.search,'?tab=ladder');
});
