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
    document.querySelector('meta[name="theme-color"]').content=night?'#141c28':'#ffffff';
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
    window.LongMaiJournal.create({market:us?'US':'A',ticker:us?st.ticker:st.code,date:d?full(d):now});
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
    lastData=data;
    const [all,big,hot]=data.indexes;
    const bits=Number(all.above)*4+Number(hot.above)*2+Number(big.above);
    const label=['三项指数均在十日线下','大票领先，全 A 仍弱','热股领先，全 A 仍弱','热股和大票领先全 A','全 A 在线上，热股和大票偏弱','大票占优，热股落后','热股占优，大票落后','三项指数均站上十日线'][bits];
    const amt=data.amount,previous=data.previousAmount;
    const note=data.live?'盘中累计':amt>0&&previous>0?'较前日 '+signed((amt-previous)/1e8,0)+' 亿':'前日数据待补';
    body.innerHTML='<div><h3>'+label+'</h3><p>'+data.date+'　'+(data.live?'盘中':'日线')+'　·　虚线为 10 日均线</p></div><div class="lm-indices"></div>';
    [all,hot,big].forEach((s,i)=>{
      const row=document.createElement('div');row.className='lm-sig-row';
      const series=s.points.slice(-20),tint=s.above?'var(--lm-up)':'var(--lm-down)';
      const name=['同花顺全 A','同花顺热股','昨成交前十'][i];
      const near=s.distance;
      row.innerHTML='<div><b>'+name+'</b><small>'+fmt(s.close)+'</small></div><div><b class="'+(s.above?'pos':'neg')+'">'+signed(near,2)+'%</b><small>距 10 日线</small></div>';
      row.title=s.code+' · MA10 '+fmt(s.ma10)+' · 当日 '+signed(s.change)+'%';
      row.lastChild.before(spark(series.map(p=>p.close),tint,series.map(p=>p.ma10),name+'与 10 日均线'));
      body.querySelector('.lm-indices').append(row);
    });
    const summary=document.createElement('div');
    summary.innerHTML='<div class="lm-amount"><div><b>'+amount(amt)+'</b><small>沪深京成交额</small></div><div><b>'+(amt>0?amt>=2.5e12?'≥ 2.5 万亿':amt>=2e12?'2 至 2.5 万亿':'低于 2 万亿':'待补充')+'</b><small>'+note+'</small></div></div>';
    const foot=document.createElement('div');foot.className='lm-sig-foot';
    foot.append(data.source+' · '+(data.live?'盘中数据':'收盘数据')+'　');
    const source=document.createElement('button');source.type='button';source.textContent='查看择时依据';source.onclick=()=>window.LongMaiJournal.openMethods();
    foot.append(source);summary.append(foot);body.append(summary);
  }
  async function selectDate(d,force=false){
    if(!/^\d{8}$/.test(d) || (d===selected&&!force))return;
    selected=d;
    const token=++revision;
    if(day(lastData?.date)!==d)offline(d,true);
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
