/* LongMai workspace. The overview and timing page use the same snapshots. */
(() => {
  'use strict';
  const byId = id => document.getElementById(id);
  const root = document.documentElement;
  const lm = window.LM;
  const frame = byId('sec07');
  const market = byId('marketBrief');
  const body = byId('lmSignalBody');
  const kpi = byId('kpiRow');
  const fmt = (value, dp=2) => Number.isFinite(value) ? value.toFixed(dp) : '—';
  const signed = (n, dp=2) => (n>0 ? '+' : '') + fmt(n,dp);
  const amount = v => v>0 ? fmt(v / 1e12)+' 万亿' : '—';
  const day = d => String(d||'').replaceAll('-','');
  const full = d => window.LongMaiCycle.fullDate(d);
  function applyTheme() {
    const night = root.classList.contains('dark');
    root.dataset.lmTheme = night ? 'dark' : 'light';
    document.querySelector('meta[name="theme-color"]').content=night?'#0e1218':'#ffffff';
    byId('lmDayNight').setAttribute('aria-label',night?'切换浅色主题':'切换深色主题');
  }
  applyTheme();
  new MutationObserver(applyTheme).observe(root,{attributes:true,attributeFilter:['class']});
  byId('lmDayNight').onclick=()=>byId('btnTheme').click();
  for (const name of ['lmMethods','lmToolMethods']) byId(name).onclick=()=>window.LongMaiJournal.openMethods();
  for (const name of ['lmJournal','lmToolJournal']) byId(name).onclick=()=>{
    byId('appSidebar').classList.remove('mobile-open');
    byId('sbBackdrop').classList.remove('open');
    window.LongMaiJournal.openList();
  };
  const studio = () => lm.ST.activeTab==='p08'?window.LongMaiUSStudio:window.LongMaiChanStudio;
  byId('lmTradeNote').onclick=()=>{
    const us=lm.ST.activeTab==='p08', st=studio().state;
    const d=day((us?studio().replayCutoff():studio().boundary()).split(' ')[0]).slice(0,8);
    const zone=us?'America/New_York':'Asia/Shanghai';
    const now=new Intl.DateTimeFormat('sv-SE',{timeZone:zone}).format(Date.now());
    window.LongMaiJournal.create({market:us?'US':'A',isIndex:!!st.isIdx,ticker:us?st.ticker:st.code,date:d?full(d):now});
  };
  const clocks=['Asia/Shanghai','America/New_York'].map(timeZone=>new Intl.DateTimeFormat('en-GB',{hour:'2-digit',minute:'2-digit',hourCycle:'h23',timeZone}));
  function tick(){
    const now=Date.now();
    byId('lmMarketClock').innerHTML='<span>北京<b>'+clocks[0].format(now)+'</b></span><span>纽约<b>'+clocks[1].format(now)+'</b></span>';
  }
  tick(); setInterval(tick,15000);
  const nav=byId('appSidebar');
  nav.querySelectorAll('.sb-nav-btn[data-tab-go]').forEach(b=>{
    const sub=b.querySelector('.sb-nav-sub');
    if(!sub)return;
    const label=()=>{b.title=sub.textContent;b.setAttribute('aria-label',b.querySelector('.sb-nav-title').textContent);};
    label();
    new MutationObserver(label).observe(sub,{childList:true,subtree:true,characterData:true});
    b.addEventListener('click',()=>{
      nav.classList.remove('mobile-open');
      byId('sbBackdrop').classList.remove('open');
    });
  });
  // Leave the native controls in place when ungrouping or moving them.
  const tools = byId('siteTools').querySelector('.site-actions');
  for (const [id,label] of [['btnCopyBriefing','复制复盘简报'],['btnWatchExportEbk','导出自选股']]) {
    const button=byId(id);
    button.classList.add('icon-btn');
    button.removeAttribute('style');
    button.textContent=label;
    tools.append(button);
  }
  const watch=byId('sbWatchList');
  const showWatch=()=>nav.classList.toggle('lm-has-watch',Number.parseInt(byId('watchCount').textContent)>0 || !!watch.querySelector('button'));
  new MutationObserver(showWatch).observe(byId('watchCount'),{childList:true,subtree:true,characterData:true});
  showWatch();
  byId('btnBackLive').textContent='最新';
  const compact = document.createElement('details');
  compact.className='lm-context';
  compact.innerHTML='<summary>仓位与情绪参考</summary>';
  const quad=byId('quadPill');
  quad.before(compact);compact.append(quad);
  byId('cycleLadder').innerHTML='连板天梯 <span aria-hidden="true">↗</span>';
  byId('cycleLadder').title='打开图中所选交易日的天梯';
  const reason=document.createElement('details');
  reason.className='cycle-reason-wrap';
  const toggle=document.createElement('summary');
  toggle.title='查看阶段依据';
  const stage=byId('cycleStage');
  stage.before(reason); toggle.append(stage); reason.append(toggle,byId('cycleReason'));
  const overview = byId('panel-p01');
  // The same comparison and intraday tools are reachable in one tap,
  // while the main page prioritises the selected session.
  const board = byId('relativeMarket');
  const expand=document.createElement('details');
  expand.className='lm-sector';
  expand.innerHTML='<summary>板块相对强弱</summary>';
  board.before(expand);
  expand.append(board);
  const extra=overview.querySelector('.cycle-advanced');
  extra.querySelector('summary').textContent='多轨情绪历史';
  const bar=byId('regimeRouterBar');
  const strategy=document.createElement('details');
  strategy.className='lm-policy';
  strategy.innerHTML='<summary>市场环境与策略</summary>';
  bar.before(strategy);strategy.append(bar);
  const helper=document.createElement('div');
  helper.className='lm-index-tools';
  helper.innerHTML='<button type="button" data-jump="v18IndexHub">指数全景</button><button type="button" data-jump="heroChartCard">大盘 K 线</button>';
  for (const btn of helper.querySelectorAll('button')) {
    btn.addEventListener('click',()=>byId(btn.dataset.jump).scrollIntoView({block:'start',behavior:'instant'}));
  }
  expand.before(helper);
  for(const detail of [expand,extra,strategy]) {
    helper.append(makeSwitch(detail));
    detail.classList.add('lm-option');
    detail.addEventListener('toggle',()=>{
      if(detail.open)for(const other of [expand,extra,strategy])if(detail!==other)other.open=false;
    });
  }
  helper.after(expand,extra,strategy);
  function makeSwitch(detail){
    const b = document.createElement('button');
    b.type='button';
    b.textContent=detail.querySelector('summary').textContent;
    b.setAttribute('aria-expanded',String(detail.open));
    b.onclick=()=>{detail.open=!detail.open};
    detail.addEventListener('toggle',()=>b.setAttribute('aria-expanded',String(detail.open)));
    return b;
  }
  // Small charts are drawn only from observed values up to the selected date.
  let seq=0;
  function spark(values,color,reference=[],caption='近 20 个交易日') {
    const out=document.createElementNS('http://www.w3.org/2000/svg','svg');
    out.setAttribute('viewBox','0 0 120 40');
    out.setAttribute('preserveAspectRatio','none');
    out.setAttribute('class','lm-micro');
    out.setAttribute('role','img');
    out.setAttribute('aria-label',caption);
    if(values.length<2 || !values.every(Number.isFinite))return out;
    const ext=[...values,...reference.filter(Number.isFinite)],min=Math.min(...ext),max=Math.max(...ext);
    const x=i=>2+i*115/(values.length-1),y=v=>max===min?20:36-(v-min)/(max-min)*31;
    const path=vs=>vs.map((v,i)=>(i?'L':'M')+fmt(x(i))+' '+fmt(y(v))).join('');
    const line=path(values), id='lmShade'+(++seq);
    out.innerHTML='<defs><linearGradient id="'+id+'" x1="0" x2="0" y1="0" y2="1"><stop stop-color="'+color+'" stop-opacity=".18"/><stop offset="1" stop-color="'+color+'" stop-opacity=".01"/></linearGradient></defs>'+
      '<path fill="url(#'+id+')" d="'+line+'L117 40H2Z"/>'+
      (reference.length===values.length && reference.every(Number.isFinite)?'<path fill="none" stroke="var(--lm-dim)" stroke-dasharray="3 3" vector-effect="non-scaling-stroke" d="'+path(reference)+'"/>':'')+
      '<path stroke="'+color+'" vector-effect="non-scaling-stroke" stroke-width="1.65" fill="none" stroke-linejoin="round" d="'+line+'"/>';
    return out;
  }
  function drawStrip(date){
    const list=kpi.querySelectorAll('.kpi');
    const {sseBars,cybBars,szaBars}=lm.ST;
    const sz=new Map(szaBars.map(b=>[b.ymd,b.amt]));
    const cut=arr=>arr.filter(b=>b.ymd<=date).slice(-20);
    [cut(sseBars),cut(cybBars),cut(sseBars)].forEach((rows,i)=>{
      const card=list[i],last=rows.at(-1);
      if(!card || !last || last.ymd!==date) return;
      card.querySelector('.lm-micro')?.remove();
      // Give the headline numbers room, with the moving averages one tap away.
      const label=card.querySelector('.s');
      card.title=label?.textContent || '';
      if(label && i<2 && !card.querySelector('.lm-ma-toggle')){
        const el=document.createElement('button');
        el.className='lm-ma-toggle'; el.type='button';
        el.setAttribute('aria-expanded','false');
        el.setAttribute('aria-label',card.querySelector('.l').textContent+'均线详情');
        el.onclick=()=>{
          const open = card.classList.toggle('lm-expanded');
          el.setAttribute('aria-expanded',String(open));
        };
        card.append(el);
      }
      const pts=rows.map(b=>i===2 ? b.amt>0 && sz.get(b.ymd)>0 ? b.amt+sz.get(b.ymd) : null : b.c);
      card.append(spark(pts,i===2?'var(--lm-accent)':last.pct>=0?'var(--lm-up)':'var(--lm-down)'));
    });
  }
  let selected='', revision=0, lastData=null;
  function offline(d,busy){
    const dates=[...new Set([...Object.keys(lm.ST.localArchive),...lm.ST.dayCache.keys(),d])].filter(t=>t<=d && lm.getDaySummary(t)).sort().slice(-20);
    const history=dates.map(t=>lm.getDaySummary(t));
    const cur=lm.getDaySummary(d);
    body.innerHTML='<div><h3>'+(busy?'正在同步三项指数':'择时数据未齐')+'</h3><p>'+full(d)+'　'+(busy?'等待同日行情':'同花顺三项指数缺少同日数据')+'</p></div>';
    if(cur && history.length>1) {
      const rows=document.createElement('div');
      rows.innerHTML='<div class="lm-keyline">同日情绪参考 · 近 '+history.length+' 个交易日</div>';
      for (const [key,title,unit,clr] of [['ztTotal','涨停家数','家','up'],['dtTotal','跌停家数','家','down'],['blowRate','炸板率','%','accent']]) {
        const row=document.createElement('div');
        row.className='lm-sig-row';
        const prev=history.at(-2)?.[key],v=cur[key];
        const delta=Number.isFinite(prev)&&Number.isFinite(v)?'较前日 '+signed(v-prev,key==='blowRate'?1:0)+(key==='blowRate'?'pt':''):'';
        row.innerHTML='<b>'+title+'</b><div><b>'+fmt(v,key==='blowRate'?1:0)+' '+unit+'</b><small>'+delta+'</small></div>';
        row.lastChild.before(spark(history.map(x=>x?.[key]),'var(--lm-'+clr+')',[],title));
        rows.append(row);
      }
      body.append(rows);
    }
    const foot=document.createElement('div');foot.className='lm-sig-foot';
    foot.textContent='全 A、热股与昨成交前十　';
    const retry=document.createElement('button');retry.type='button';retry.textContent='刷新择时';retry.onclick=()=>selectDate(d,true);
    foot.append(retry);body.append(foot);
  }
  function signals(data){
    if (!data || day(data.date)!==selected || data.indexes?.length!==3) return;
    if (!data.indexes.every(s=>s && Array.isArray(s.points) && Number.isFinite(s.distance) && Number.isFinite(s.close) && Number.isFinite(s.ma10))) {
      offline(selected,false);
      return;
    }
    lastData=data;
    const [all,big,hot]=data.indexes;
    const bits=Number(all.above)*4+Number(hot.above)*2+Number(big.above);
    const label=['三项均在十日线下','仅大票在十日线上','仅热股在十日线上','热股、大票在十日线上','仅全 A 在十日线上','全 A、大票在十日线上','全 A、热股在十日线上','三项均在十日线上'][bits];
    const amt=data.amount,previous=data.previousAmount;
    const note=data.live?'盘中累计':amt>0&&previous>0?'较前日 '+signed((amt-previous)/1e8,0)+' 亿':'前日数据待补';
    body.innerHTML='<div class="lm-insight"><h3>'+label+'</h3><div class="lm-levels"><span>'+data.date+' · '+(data.live?'盘中':'收盘')+'</span><span>距 10 日线</span></div></div><div class="lm-indices"></div>';
    [all,hot,big].forEach((s,i)=>{
      const row=document.createElement('div');row.className='lm-sig-row';
      const series=s.points.slice(-20),tint=s.above?'var(--lm-up)':'var(--lm-down)';
      const name=['同花顺全 A','同花顺热股','昨成交前十'][i];
      const near=s.distance;
      row.innerHTML='<div><b>'+name+'</b><small>'+fmt(s.close)+'</small></div><div><b class="'+(s.above?'pos':'neg')+'">'+signed(near,2)+'%</b></div>';
      row.title=s.code+' · MA10 '+fmt(s.ma10)+' · 当日 '+signed(s.change)+'%';
      row.lastChild.before(spark(series.map(p=>p.close),tint,series.map(p=>p.ma10),name+'与 10 日均线'));
      body.querySelector('.lm-indices').append(row);
    });
    const summary=document.createElement('div');
    summary.innerHTML='<div class="lm-amount"><div><b>'+amount(amt)+'</b><small>沪深京成交额</small></div><div><b>'+(amt>0?amt>=2.5e12?'≥ 2.5 万亿':amt>=2e12?'2 至 2.5 万亿':'低于 2 万亿':'待补充')+'</b><small>'+note+'</small></div></div>';
    const foot=document.createElement('div');foot.className='lm-sig-foot';
    foot.append(data.source+' · 虚线为 10 日线');
    const source=document.createElement('button');source.type='button';source.textContent='查看择时依据';source.onclick=()=>window.LongMaiJournal.openMethods();
    foot.append(source);summary.append(foot);body.append(summary);
  }
  async function selectDate(d,force=false){
    if(!/^\d{8}$/.test(d) || (d===selected&&!force))return;
    selected=d;
    const token=++revision;
    if(day(lastData?.date)!==d) {
      lastData=null;
      offline(d,true);
    }
    const api=frame.contentWindow?.LongMaiTiming;
    if(!api){
      if(frame.contentDocument?.readyState==='complete' && frame.contentWindow?.location.href!=='about:blank')offline(d,false);
      return;
    }
    const data=await api.summary(d).catch(()=>null);
    if(token!==revision)return;
    if(data)signals(data);
    else if(day(lastData?.date)!==d)offline(d,false);
  }
  window.addEventListener('longmai:timing-ready',()=>selectDate(selected,true));
  window.addEventListener('longmai:timing',e=>signals(e.detail));
  window.LongMaiHome={selectDate,update(d){drawStrip(d);selectDate(d,true)}};
  const bootDate=market.dataset.anchor||lm.ST.selectedYmd;
  if(bootDate)window.LongMaiHome.update(bootDate);
})();
