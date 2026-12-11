/* LongMai chart desk · Native multi-timeframe candles and date-aligned relative performance. */
(() => {
  'use strict';
  const id = key => document.getElementById(key);
  const CN = window.LongMaiChanStudio, US = window.LongMaiUSStudio;
  const engine=window.LongMaiChanEngine;
  const labels = {day:'日线',week:'周线',m60:'60 分',m30:'30 分',m15:'15 分',m5:'5 分',m1:'1 分'};
  const groups = [['day','m60','m15','m5'],['m60','m15','m5','m1'],['week','day','m60','m30']];
  const base = document.createElement('dialog');
  base.id='lmMulti';base.setAttribute('aria-label','多周期研究');
  document.body.append(base);
  const node = (tag,cls,parent,text='')=>{
    const n=document.createElement(tag);
    if(cls) n.className=cls;
    if(text)n.textContent=text;
    parent?.append(n);
    return n;
  };
  const button=(box,text,handler,cls='')=>{
    const n=node('button',cls,box,text);n.type='button';n.onclick=handler;return n;
  };
  const choice=(holder,list,initial,label,change)=>{
    const el=node('select','',holder);el.setAttribute('aria-label',label);
    list.forEach((text,i)=>el.add(new Option(text,String(i))));
    el.value=initial;el.onchange=()=>change(+el.value);return el;
  };
  const money=(v,dp=2)=>Number.isFinite(v)?v.toFixed(dp):'—';
  const pct=v=>Number.isFinite(v)?(v>0?'+':'')+v.toFixed(2)+'%':'—';
  const colors=()=> {
    const style=getComputedStyle(base);
    const c=token=>style.getPropertyValue('--lm-'+token).trim();
    return {surface:c('surface'),ink:c('ink'),dim:c('muted'),grid:c('grid'),blue:c('accent'),up:c('up'),down:c('down'),line:c('line')};
  };
  let revision=0, entries=[], desk, mode='grid', preset=0, windowIndex=1, busy=false, strokes=true, zones=true;
  function release(){
    ++revision;
    for (const p of entries){p.ro.disconnect();p.chart.remove()}
    entries=[];
    base.replaceChildren();
  }
  function context(){
    const us=window.LM.ST.activeTab==='p08', state=us?US.state:CN.state;
    const symbol=us?state.ticker:state.code;
    const cap=us?US.replayCutoff():CN.boundary();
    const key=us?symbol:state.sym;
    return {us,symbol,cap,key,idx:state.isIdx,name:state.name||symbol,biMode:state.biMode,green:!!state.greenUp,gap:us||!!state.layers?.allowGapBi};
  }
  const isHere=token=>token===revision && base.open && desk.key===context().key && desk.cap===context().cap;
  const priceDigits=s=>engine.pricePrecision(s.symbol,s.idx);
  const at=(b,tf)=>desk.us?US.closeAt?.(b,tf)||b.t:CN.barTime(b,true,tf);
  function dateLabel(b,tf){
    const val=at(b,tf);
    return tf.startsWith('m') ? val.slice(5,16) : b.t.slice(0,10);
  }
  async function candles(item,tf,force){
    if(desk.us)return US.getKlines(item.symbol,tf,force);
    const close=desk.cap;
    const raw=await CN.fetchKlines(item.key,tf,force);
    return window.LongMaiTVCore.normalizeBars(CN.barsUntil(raw?.bars||[],tf,close),tf.startsWith('m'));
  }
  function panelChart(slot,tf){
    const pal=colors();
    const chart=LightweightCharts.createChart(slot,{
      width:Math.max(10,slot.clientWidth),height:Math.max(10,slot.clientHeight),
      layout:{background:{type:'solid',color:pal.surface},textColor:pal.dim,fontSize:11,fontFamily:'Inter,system-ui,sans-serif'},
      grid:{vertLines:{visible:false},horzLines:{color:pal.grid}},
      crosshair:{mode:0,vertLine:{color:pal.dim,labelBackgroundColor:pal.ink},horzLine:{color:pal.dim,labelBackgroundColor:pal.ink}},
      localization:{locale:'zh-CN',dateFormat:'yyyy-MM-dd'},
      timeScale:{borderColor:pal.line,timeVisible:tf.startsWith('m'),secondsVisible:false,rightOffset:3},
      rightPriceScale:{borderColor:pal.line,scaleMargins:{top:.09,bottom:.25},minimumWidth:55},
      handleScroll:{vertTouchDrag:false},handleScale:{pinch:true}
    });
    const ro=new ResizeObserver(()=>{if(slot.clientWidth&&slot.clientHeight)chart.resize(slot.clientWidth,slot.clientHeight)});
    ro.observe(slot);
    const item={chart,ro,slot,tf};entries.push(item);
    return item;
  }
  const timestamp=t=>t && typeof t==='object'?t.year+'-'+String(t.month).padStart(2,'0')+'-'+String(t.day).padStart(2,'0'):t;
  function updateReadout(p,b){
    if (!b){p.read.textContent='此时段暂无数据';return}
    const fmt=n=>money(n,p.dp);
    p.read.textContent=dateLabel(b,p.tf)+'　开 '+fmt(b.o)+'　高 '+fmt(b.h)+'　低 '+fmt(b.l)+'　收 '+fmt(b.c);
  }
  function sync(from,time){
    if(busy)return;
    busy=true;
    try{
      const b=from.map.get(timestamp(time));
      const key=b&&at(b,from.tf);
      for(const p of entries){
        if(!p.rows)continue;
        if(!b){updateReadout(p,p.rows.at(-1));p.chart.clearCrosshairPosition();continue}
        if(from===p){updateReadout(p,b);continue}
        // Match a completed bar rather than a subsequent close in the other pane.
        let lo=0,hi=p.keys.length;
        while(lo<hi){const mid=(lo+hi)>>1;if(p.keys[mid]<=key)lo=mid+1;else hi=mid}
        const peer=p.rows[lo-1];
        updateReadout(p,peer);
        if(peer)p.chart.setCrosshairPosition(peer.c,peer._tvTime,p.series);
        else p.chart.clearCrosshairPosition();
      }
    } finally{busy=false}
  }
  function renderChart(slot,tf,read,key,rows){
    const p=panelChart(slot,tf),pal=colors();
    const precision=priceDigits(desk);
    const priceFormat={type:'price',precision,minMove:10**(-precision)};
    const up=desk.green?pal.down:pal.up,down=desk.green?pal.up:pal.down;
    const series=p.chart.addCandlestickSeries({upColor:up,downColor:down,borderVisible:false,wickUpColor:up,wickDownColor:down,priceFormat});
    series.setData(rows.map(b=>({time:b._tvTime,open:b.o,high:b.h,low:b.l,close:b.c})));
    const vols=rows.filter(b=>Number.isFinite(b.v)&&b.v>=0);
    if(vols.length){
      const vol=p.chart.addHistogramSeries({priceScaleId:'vol',priceFormat:{type:'volume'},lastValueVisible:false,priceLineVisible:false});
      vol.priceScale().applyOptions({scaleMargins:{top:.82,bottom:.01}});
      vol.setData(vols.map(b=>({time:b._tvTime,value:b.v,color:(b.c>=b.o?up:down)+'77'})));
    }
    Object.assign(p,{series,rows,read,dp:precision,map:new Map(rows.map(b=>[b._tvTime,b])),keys:rows.map(b=>at(b,tf))});
    const result=rows.length>=5?engine.analyze(rows,{tf,code:desk.symbol,isIdx:desk.idx,biMode:desk.biMode,allowGapBi:desk.gap}):null;
    const line=(color,lineWidth=1,lineStyle=0)=>p.chart.addLineSeries({color,lineWidth,lineStyle,lastValueVisible:false,priceLineVisible:false,crosshairMarkerVisible:false,priceFormat});
    if(result){
      const pts=new Map();
      for(const s of result.strokes){pts.set(s.startRaw,s.startPrice);pts.set(s.endRaw,s.endPrice)}
      if(pts.size){
        p.stroke=line(document.documentElement.classList.contains('dark')?'#86afcf':'#426b97',2);
        p.stroke.setData([...pts].sort((a,b)=>a[0]-b[0]).filter(([i])=>rows[i]).map(([i,value])=>({time:rows[i]._tvTime,value})));
        p.stroke.applyOptions({visible:strokes});
      }
      p.borders=[];
      for(const h of result.hubs.slice(-3)){
        if(!rows[h.startRaw]||!rows[h.endRaw]||h.endRaw<=h.startRaw)continue;
        for(const px of [h.zg,h.zd]){
          const l=line(pal.blue,1,2);
          l.setData([h.startRaw,h.endRaw].map(i=>({time:rows[i]._tvTime,value:px})));
          l.applyOptions({visible:zones});p.borders.push(l);
        }
      }
      const latest=result.hubs.at(-1);
      node('small','',key,latest?'中枢 '+money(latest.zd,precision)+' – '+money(latest.zg,precision):'未形成中枢');
    }
    updateReadout(p,rows.at(-1));
    p.chart.timeScale().setVisibleLogicalRange({from:Math.max(-.5,rows.length-(slot.clientWidth>560?92:55)),to:rows.length+2});
    p.chart.subscribeCrosshairMove(e=>sync(p,e.time));
  }
  function awaiting(slot,text,retry){
    slot.replaceChildren();
    const holder=node('div','mv-load',slot,text);
    if(retry)button(holder,'重新读取',retry);
  }
  function toolbar(header,view){
    const title=node('div','mv-title',header);
    node('h2','',title,desk.name+(desk.name===desk.symbol?'':'　'+desk.symbol));
    const d=desk.cap;
    const cutoff=desk.us?d:d&&d.slice(0,4)+'-'+d.slice(4,6)+'-'+d.slice(6,8)+' '+d.slice(8,10)+':'+d.slice(10,12);
    node('span','mv-sub',title,(desk.us?'美东时间':'北京时间')+' · '+(d?'回放至 '+cutoff:'行情快照'));
    const btns=node('div','mv-actions',header);
    for(const [m,label] of [['grid','四屏联动'],['compare','强弱对比']]){
      const b=button(btns,label,()=>render(m));
      b.setAttribute('aria-pressed',String(view===m));
    }
    button(btns,'刷新',()=>render(view,true));
    button(btns,'×',()=>base.close(),'mv-close').setAttribute('aria-label','关闭研究窗口');
  }
  function grid(token,force){
    const bar=node('div','mv-controls',base),options=node('div','mv-settings',bar);
    choice(options,groups.map(g=>g.map(v=>labels[v]).join(' / ')),preset,'周期组合',v=>{preset=v;render(mode)});
    for(const label of ['笔','中枢']){
      const wrap=node('label','',options);
      const cb=node('input','',wrap);cb.type='checkbox';cb.checked=label==='笔'?strokes:zones;
      wrap.append(label);
      cb.onchange=()=>{
        if(label==='笔')strokes=cb.checked;else zones=cb.checked;
        entries.forEach(p=>{p.stroke?.applyOptions({visible:strokes});p.borders?.forEach(l=>l.applyOptions({visible:zones}))});
      };
    }
    node('span','mv-sub',bar,'十字线按收盘时点联动 · 各图可独立缩放');
    const body=node('div','mv-body',base);
    for(const tf of groups[preset]){
      const box=node('section','mv-pane',body);
      const caption=node('div','mv-caption',box),key=node('div','mv-key',caption);
      node('strong','',key,labels[tf]);
      const read=node('div','mv-value',caption);
      const slot=node('div','mv-pane-chart',box);
      const run=async(reload=false)=>{
        awaiting(slot,'读取 '+labels[tf]+'…');
        try{
          const rows=await candles(desk,tf,reload);
          if(!isHere(token))return;
          if(!rows?.length){awaiting(slot,'该时段暂无完整 K 线',()=>run(true));return}
          slot.replaceChildren();
          if(rows._proxyEtf)node('b','',key,rows._proxyEtf+' 代理');
          renderChart(slot,tf,read,key,rows);
        }catch(err){
          if(isHere(token)){console.warn('四屏图表',tf,err);awaiting(slot,'本周期暂不可用',()=>render(mode,true))}
        }
      };
      run(force);
    }
  }
  function defaults(){
    const cn=(symbol,name,idx=true)=>({key:CN.codeToSym(symbol,idx),symbol,name,idx});
    const others=desk.us?['QQQ','SOXX','MU','SNDK'].map(symbol=>({symbol,key:symbol,name:symbol})):
      [cn('000001','上证指数'),cn('399006','创业板指'),cn('000688','科创50'),cn('000300','沪深300')];
    return [desk,...others.filter(t=>t.key!==desk.key)].slice(0,4);
  }
  let compareTo=[];
  async function compare(token,force){
    const ctl=node('div','mv-controls',base),filters=node('div','mv-settings',ctl);
    choice(filters,['5 个交易日','20 个交易日','60 个交易日','120 个交易日'],windowIndex,'比较区间',i=>{windowIndex=i;render(mode)});
    const form=node('form','mv-settings',ctl);
    const input=node('input','',form);input.type='text';input.maxLength=14;
    input.placeholder=desk.us?'美股代码':'股票代码';input.setAttribute('aria-label','新增对照标的');
    const submit=node('button','',form,'加入对比');submit.type='submit';
    button(form,'重置',()=>{compareTo=defaults();render(mode)});
    form.onsubmit=e=>{
      e.preventDefault();
      const v=input.value.trim().toUpperCase();
      const key=desk.us?v:CN.codeToSym(v);
      if(!(desk.us?/^[A-Z.][A-Z0-9.\-]{0,13}$/:/^\d{6}$/).test(v))return input.setCustomValidity('请输入正确的证券代码'),input.reportValidity();
      if(compareTo.some(c=>c.key===key))return input.setCustomValidity('该标的已在列表中'),input.reportValidity();
      if(compareTo.length>=8)return input.setCustomValidity('最多同时比较 8 个标的，可重置列表'),input.reportValidity();
      compareTo.push({symbol:v,key,name:v,idx:false});render(mode);
    };
    input.oninput=()=>input.setCustomValidity('');
    const surface=node('div','mv-compare',base);
    const info=node('div','mv-pair',surface);
    const list=node('div','mv-list',surface);
    const slot=node('div','mv-pane-chart',surface);
    const foot=node('div','mv-note',surface);
    awaiting(slot,'正在对齐交易日…');
    const done=await Promise.allSettled(compareTo.map(it=>candles(it,'day',force)));
    if(!isHere(token))return;
    let series=done.map((res,i)=>({...compareTo[i],data:new Map((res.value||[]).filter(b=>b.c>0).map(b=>[b._tvTime,b.c]))}));
    const limit=[5,20,60,120][windowIndex];
    const skipped=[];
    const common=(dates,it)=>dates.filter(k=>it.data.has(k));
    let dates=[...series[0].data.keys()];
    if(dates.length<2){awaiting(slot,'当前标的缺少日线，无法比较',()=>render(mode,true));return}
    const last=dates.at(-1);
    series=series.filter(it=>{
      const matches=common(dates,it);
      if(matches.length<2||matches.at(-1)!==last){skipped.push(it.name);return false}
      dates=matches;return true;
    });
    if(series.length<2){awaiting(slot,'未取得同日对照行情，可输入其他代码',()=>render(mode,true));return}
    dates=dates.slice(-limit-1);
    const pal=colors(),palette=document.documentElement.classList.contains('dark')
      ? [pal.blue,'#83baf4','#49c9b2','#c7a3eb','#ff8696','#70d3ea','#a8c082','#f09867']
      : [pal.blue,'#3769bc','#00836d','#9050bc','#d54964','#387592','#758831','#ba5329'];
    info.textContent=dates[0]+' 至 '+dates.at(-1)+'　·　共同交易日收盘累计变动　·　'+(dates.length-1)+' 个涨跌区间';
    slot.replaceChildren();
    const p=panelChart(slot,'day');
    p.chart.priceScale('right').applyOptions({scaleMargins:{top:.12,bottom:.12}});
    const readouts=[];
    for(const [i,item] of series.entries()){
      const first=item.data.get(dates[0]);
      const line=p.chart.addLineSeries({color:palette[i],lineWidth:i?2:3,priceLineVisible:false,lastValueVisible:false,priceFormat:{type:'percent',precision:2,minMove:.01}});
      const values=dates.map(time=>({time,value:100*(item.data.get(time)/first-1)}));
      line.setData(values);
      const chip=button(list,'',()=>{
        const next=chip.getAttribute('aria-pressed')!=='true';
        if(!next&&list.querySelectorAll('[aria-pressed="true"]').length===1)return;
        chip.setAttribute('aria-pressed',String(next));line.applyOptions({visible:next});
      });
      chip.setAttribute('aria-pressed','true');
      node('i','',chip).style.background=palette[i];chip.append(desk.us?item.symbol:item.name);
      const value=node('b','',chip,pct(values.at(-1).value));
      readouts.push({value,values});
    }
    p.chart.subscribeCrosshairMove(param=>{
      const n=dates.indexOf(timestamp(param.time));
      readouts.forEach(r=>{r.value.textContent=pct(r.values.at(n).value)});
      info.textContent=dates[0]+' 至 '+dates.at(n)+'　·　共同交易日收盘累计变动　·　'+(n<0?dates.length-1:n)+' 个涨跌区间';
    });
    p.chart.timeScale().fitContent();
    foot.textContent='以首个共同交易日的收盘价为基准。'+(skipped.length?' 未对齐或缺失的标的已排除　'+skipped.join('、'):'');
  }
  function render(next,force=false){
    release();
    const token=revision;
    mode=next;
    toolbar(node('div','mv-header',base),next);
    if(next==='grid')grid(token,force);
    else compare(token,force).catch(err=>{if(isHere(token)){console.warn(err);node('p','mv-note',base,'无法读取同日行情，请刷新再试。')}});
  }
  function open(mode){
    desk=context();
    if ((desk.us?US.state:CN.state).loading || !desk.symbol) {
      if (!base.open) base.showModal();
      release();
      const token=revision;
      const header=node('div','mv-header',base);
      node('div','mv-title',header,'正在读取当前标的…');
      button(header,'×',()=>base.close(),'mv-close').setAttribute('aria-label','关闭研究窗口');
      const start=Date.now();
      const wait=()=>{
        if(token!==revision || !base.open)return;
        const state=desk.us?US.state:CN.state;
        if(!state.loading && context().symbol){open(mode);return}
        if(Date.now()-start>18000){
          header.firstChild.textContent='暂未取得当前标的';
          button(header,'重新读取',()=>open(mode));
          return;
        }
        setTimeout(wait,180);
      };
      wait();
      return;
    }
    compareTo=defaults();
    if(!base.open)base.showModal();
    render(mode);
  }
  function guard(){if(base.open&&(context().key!==desk.key||context().cap!==desk.cap))base.close()}
  base.addEventListener('close',()=>{if(!base.open)release()});
  base.addEventListener('keydown',e=>e.stopPropagation());
  window.addEventListener('popstate',()=>{if(base.open)base.close()});
  new MutationObserver(guard).observe(document.body,{attributes:true,attributeFilter:['data-workspace']});
  document.addEventListener('lm-replay-change',guard,true);
  window.LongMaiDesk={openGrid:()=>open('grid'),openCompare:()=>open('compare')};
  id('lmViewGrid').onclick=window.LongMaiDesk.openGrid;
  id('lmViewCompare').onclick=window.LongMaiDesk.openCompare;
})();
