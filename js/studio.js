/* Both workspaces keep their native charts, feeds, gesture handlers and controls.
 * Only relocate tool groups once, after each lazy-loaded shell has been built. */
(() => {
  'use strict';
  const paths = {
    search: '<circle cx="10" cy="10" r="6.5"/><path d="M15 15l6 6"/>',
    layers: '<path d="M2 7l10-5 10 5-10 5L2 7zm0 5 10 5 10-5M2 17l10 5 10-5"/>',
    replay: '<path d="M3 4v16l10-8zM14 4l7 8-7 8"/>',
    full: '<path d="M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5"/>',
    close: '<path d="M9 4v5H4m16 0h-5V4m0 16v-5h5M4 15h5v5"/>',
    dual: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M12 4v16"/>',
    dock: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M15 4v16m2-12h2m-2 4h2"/>',
    moon: '<path d="M20.6 14.8A9 9 0 019.2 3.4 9 9 0 1020.6 14.8Z"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m7 1-1.5 1.5M22 12h-2m-1 7-1.5-1.5M12 22v-2m-7-1 1.5-1.5M2 12h2m1-7 1.5 1.5"/>',
    indicator: '<path d="M2 17l5-6 5 4 9-10M3 21h18M16 5h5v5"/>',
    market: '<path d="M4 17h3m-3-5h5M4 7h8m3 6 3 3 3-3"/>',
    star: '<path d="M12 2l3 6.6 7 .8-5.2 5 1.4 7-6.2-3.5-6.2 3.5 1.4-7-5.2-5 7-.8z"/>'
  };
  function make(tag, name, parent) {
    const el = document.createElement(tag);
    el.className = name;
    if (tag === 'button') el.type = 'button';
    if (parent) parent.append(el);
    return el;
  }
  function icon(key) {
    const img = make('span', 'lm-studio-icon');
    img.setAttribute('aria-hidden', 'true');
    img.innerHTML = '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' + paths[key] + '</svg>';
    return img;
  }
  // Native renderers replace button labels when state changes. Use aria-label
  // as the durable accessible name; never replace handlers or button identity.
  function decorate(btn, key, label, short) {
    if (!btn) return;
    btn.title = label;
    btn.setAttribute('aria-label',label);
    btn.classList.add('lm-studio-tool');
    if (short) btn.classList.add('lm-studio-short');
    const paint = () => {
      if (btn.querySelector('.lm-studio-icon')) return;
      const show = make('span','lm-tool-text');
      show.textContent = (btn.textContent || label).replace(/^[^A-Za-z0-9\u3400-\u9fff]+/,'').trim() || label;
      if (key === 'indicator') show.textContent = '指标';
      const img = icon(key);
      if (key === 'full') img.innerHTML = icon('full').innerHTML + icon('close').innerHTML;
      if (key === 'moon') img.innerHTML = icon('moon').innerHTML + icon('sun').innerHTML;
      btn.replaceChildren(img,show);
    };
    paint();
    new MutationObserver(paint).observe(btn, {childList:true});
  }
  function enhance(shell) {
    if (!shell || shell.classList.contains('lm-studio')) return;
    const us = shell.id === 'usShell';
    const find = s => shell.querySelector(s);
    const bar = find('.tv-header-stack');
    const quote = find('.tv-cur-badge');
    const tools = find('.tv-topbar');
    const sub = find('.tv-subbar');
    const main = find('.tv-stage');
    if (!bar || !quote || !tools || !sub || !main) return;
    const action = k => find('[data-'+(us?'us':'tv')+'-act="'+k+'"]');
    const put = (row,...els) => els.filter(Boolean).forEach(el=>row.append(el));
    const mode = find('.chart-mode');
    const settings = find('.chart-settings');
    const search = find('.tv-sym-wrap');
    const inp = find('.tv-inline-inp');
    const market = find('.us-universe');
    const theme = action('theme');
    const full = action('fullscreen');
    const groups = [...tools.querySelectorAll(':scope > .tv-tb-grp')];
    const rail = find('.tv-rail');
    const tf = find('.tv-tf-group');
    const replay = find('.lm-replay-trigger');
    shell.classList.add('lm-studio');

    // 1. Instrument identity, symbol switcher and personal tools.
    const identity = make('div','lm-instrument-row');
    bar.prepend(identity);
    put(identity,quote);
    const quick = make('div','lm-instrument-peers',identity);
    put(quick,find('.us-quick-picks'),...tools.querySelectorAll('.tv-idx-pill'));
    put(identity,search);
    const searchOpen = make('button','lm-symbol-open',identity);
    decorate(searchOpen,'search','搜索标的',true);
    inp.placeholder = us ? '代码或美股名称' : '代码或名称';
    inp.setAttribute('aria-label',inp.placeholder);
    put(identity,find('#tvStarWrap'),action('watch'),theme,full);
    decorate(action('watch'),'star','加入或移出自选',true);
    const starWrap = find('#tvStarWrap');
    if(starWrap) {
      const syncStar = () => {
        const b = starWrap.querySelector('button');
        if (b) decorate(b,'star','加入或移出自选',true);
      };
      syncStar();
      new MutationObserver(syncStar).observe(starWrap, {childList:true});
    }
    decorate(theme,'moon','切换图表深浅色',true);
    decorate(full,'full','切换图表全屏',true);

    // 2. Primary chart controls, with the less frequent tools in a disclosure.
    const controls = make('div','lm-time-row');
    identity.after(controls);
    put(controls,tf);
    const actions = find('.chart-view-action');
    controls.append(actions);
    if (market) {
      const summary = market.querySelector('summary');
      summary.textContent = '市场';
      summary.title='市场列表与时段';
      summary.prepend(icon('market'));
      actions.prepend(market);
    }
    settings.textContent = '图层';
    settings.title = '图层与工具';
    settings.prepend(icon('layers'));
    settings.setAttribute('aria-label','图层与工具');
    const indicator = action('ind-picker');
    put(actions,mode,replay,indicator,settings,action('dual'),action('dock'));
    decorate(replay,'replay','逐根回放');
    decorate(indicator,'indicator','指标与副图');
    decorate(action('dual'),'dual','双屏联动');
    decorate(action('dock'),'dock','显示或收起诊断面板');
    const extras = make('div','lm-studio-extras');
    controls.after(extras);
    put(extras,tools,sub);
    if (!us) put(sub,action('to-timing'));
    groups.forEach(row => row.querySelectorAll('.tv-sep').forEach(sep => sep.remove()));
    if(rail) rail.querySelectorAll('button').forEach(b=>b.setAttribute('aria-label',b.title));
    // Keep the OHLC legend and chip levels outside the measured universe of
    // the K-line canvas. Overlays now align with the exact plot on phones.
    const column = make('div','lm-plot-column');
    main.before(column);
    const readout = make('div','lm-plot-readout',column);
    put(readout,find('.tv-hud'),find('.tv-chip-bar'));
    column.append(main);
    // Native mobile CSS normally hides drawing controls under the layers flyout.
    if (rail) {
      const compact = matchMedia('(max-width:768px)');
      const placeRail = () => compact.matches ? extras.append(rail) : column.before(rail);
      placeRail();
      compact.addEventListener('change',placeRail);
    }

    // Keep tab labels concise and avoid multi-colour emoji in the tool chrome.
    shell.querySelectorAll('.tv-dock-tab,.tv-preset-btn,.tv-menu-trigger,.tv-subbar .tv-ico-btn,.tv-subbar [data-us-layer]').forEach(btn=>{
      const label = btn.firstChild;
      if (label?.nodeType === 3) label.nodeValue = label.nodeValue.replace(/^[^A-Za-z0-9\u3400-\u9fff]+/,'');
    });
    const closeTools = () => {
      shell.classList.remove('settings-open');
      settings.setAttribute('aria-expanded','false');
    };
    const closeSearch = () => {
      shell.classList.remove('lm-find');
      searchOpen.setAttribute('aria-expanded','false');
    };
    const openSearch = () => {
      if (market) market.open = false;
      shell.classList.add('lm-find');
      searchOpen.setAttribute('aria-expanded','true');
      inp.focus({preventScroll:true});
      inp.select();
    };
    searchOpen.addEventListener('click',()=>{
      if(shell.classList.contains('lm-find')) closeSearch();
      else { openSearch(); inp.click(); }
    });
    // The existing mobile symbol picker also reveals settings; limit this
    // action to the search field in the new layout.
    quote.addEventListener('click',e=>{
      if(e.target.closest('.instrument-pick')) { closeTools(); openSearch(); inp.click(); }
    });
    if (market) market.addEventListener('toggle',()=>{ if (market.open) closeTools(); });
    document.addEventListener('click',e=>{
      if (market?.open && (!market.contains(e.target) || e.target.closest('[data-us-pick]'))) market.open=false;
      if (shell.classList.contains('lm-find') && !e.target.closest('.lm-symbol-open,.instrument-pick,.tv-inline-inp,.tv-inline-box svg')) closeSearch();
      if (e.target.closest('.lm-studio-extras [data-tv-tool],.lm-studio-extras [data-tv-preset]')) closeTools();
      if (shell.classList.contains('settings-open') && !e.target.closest('.lm-studio-extras,.chart-settings,.tv-menu-pop,.tv-rail,.tv-ip-pop,.lm-cost-pop,.tv-ip-backdrop,.tv-ind-picker')) closeTools();
    });
    shell.addEventListener('keydown',e=>{
      if(e.key==='Escape'){
        if(e.target===inp) { e.preventDefault(); inp.blur(); }
        find('.tv-search-pop')?.classList.remove('open');
        closeTools();
        closeSearch();
        if(market) market.open=false;
      }
      if(e.key==='Enter' && e.target===inp)closeSearch();
    });
    // Named data-bearing UI remains native. A study or drawing command
    // entered from the tool menu should be visible immediately.
    shell.addEventListener('click',e=>{
      if(e.target.closest('[data-tv-tool],[data-tv-preset],[data-us-layer],[data-tv-layer],.tv-ind-sticky-btn') && shell.classList.contains('simple-mode')) mode.click();
    },true);
    // Apply the app palette at mount and on global changes only. A local
    // chart theme remains available for contrast-sensitive reading.
    const sync = () => {
      const light = document.documentElement.dataset.lmTheme !== 'dark';
      if (shell.classList.contains('tv-light') !== light) theme.click();
    };
    sync();
    new MutationObserver(sync).observe(document.documentElement,{attributes:true,attributeFilter:['data-lm-theme']});
  }
  function boot(){
    for(const root of document.querySelectorAll('#chanStudioRoot,#usChanStudioRoot')){
      const mount = () => enhance(root.querySelector('.tv-shell'));
      new MutationObserver(mount).observe(root,{childList:true});
      mount();
    }
  }
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',boot,{once:true});
  else boot();
})();
