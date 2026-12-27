(() => {
  'use strict';
  const $ = (query, parent = document) => parent.querySelector(query);
  const all = (query, parent = document) => [...parent.querySelectorAll(query)];
  const root = document.documentElement;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const glide = 'cubic-bezier(.22,1,.36,1)';
  const sweep = 'cubic-bezier(.47,0,.36,1)';
  const depart = 'cubic-bezier(.55,0,.78,.28)';
  const pages = all('header nav a').map(a => ({
    url: new URL(a.href), label: a.textContent.trim()
  }));
  function pageNumber(url) {
    return pages.findIndex(({url: p}) => p.origin === url.origin &&
      (p.pathname === url.pathname || (p === pages[0].url && new URL('.', p).pathname === url.pathname)));
  }
  let current = pageNumber(new URL(location.href));
  let busy = false;
  let observer;

  // Delegation keeps the contact buttons working after an in-place navigation.
  document.addEventListener('click', async event => {
    const button = event.target.closest('[data-copy]');
    if (!button) return;
    try {
      await navigator.clipboard.writeText(button.dataset.copy);
      button.textContent = 'Copied';
      setTimeout(() => { button.textContent = 'Copy'; }, 1600);
    } catch { window.prompt('Copy address', button.dataset.copy); }
  });

  if (!Element.prototype.animate || current < 0) {
    root.classList.remove('starting');
    return;
  }

  const element = (name, parent, text = '') => {
    const span = document.createElement('span');
    span.className = name;
    span.textContent = text;
    parent.append(span);
    return span;
  };

  function split(container, text) {
    return Array.from(text, letter => element('glyph', container, letter === ' ' ? '\u00a0' : letter));
  }
  for (const link of all('nav a')) {
    const text = link.textContent.trim();
    link.setAttribute('aria-label', text);
    link.replaceChildren();
    const label = element('label', link);
    label.setAttribute('aria-hidden', 'true');
    split(label, text).forEach((glyph, i) => {
      glyph.dataset.letter = glyph.textContent;
      glyph.style.setProperty('--order', i);
      glyph.style.setProperty('--back', text.length - 1 - i);
    });
  }

  // Keep the curtain outside the page content, with an independent stepped edge.
  const veil = document.createElement('div');
  veil.className = 'veil';
  veil.hidden = true;
  veil.setAttribute('aria-hidden', 'true');
  const north = element('lip north', veil);
  const south = element('lip south', veil);
  const line = element('line', veil);
  const dot = element('dot', line);
  const words = element('words', line);
  document.body.append(veil);

  const effects = new Set();
  function animate(node, frames, duration, easing = glide, delay = 0, fill = 'backwards') {
    if (reduce.matches) return;
    const fx = node.animate(frames, { duration, easing, delay, fill });
    effects.add(fx);
    fx.finished.then(() => effects.delete(fx), () => effects.delete(fx));
    return fx;
  }
  const move = y => 'translate3d(0,' + y + ',0)';
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
  function clearVeil() {
    veil.hidden = true;
    veil.classList.remove('welcome');
    veil.querySelector('canvas')?.remove();
    veil.style.removeProperty('background-color');
    veil.getAnimations({subtree:true}).forEach(a => a.cancel());
    words.replaceChildren();
    root.classList.remove('moving', 'starting');
    busy = false;
  }

  function sweepEdge(sign, opening, duration) {
    const offset = move((opening ? -sign : sign) * 114 + '%');
    const lip = (sign > 0) === opening ? south : north;
    animate(lip, [
      {transform:'scaleY(0)'}, {transform:'scaleY(1)',offset:.25}, {transform:'scaleY(1)',offset:.77}, {transform:'scaleY(0)'}
    ], duration, 'ease-in-out');
    return animate(veil, {transform:opening ? [move(0),offset] : [offset,move(0)]},
      duration, opening ? 'cubic-bezier(.48,0,.33,1)' : sweep, 0, 'both');
  }

  // Each letter travels only one line. The order also reverses on the way back.
  function wave(letters, sign, entering, delay, duration, step) {
    const shifted = {transform:move((entering ? sign : -sign)*110 + '%'),opacity:0};
    const normal = {transform:move(0),opacity:1};
    letters.forEach((g, i) => {
      const order = sign > 0 ? i : letters.length-1-i;
      animate(g, entering ? [shifted,normal] : [normal,shifted],
        duration, entering ? glide : depart, delay + order*step, entering?'backwards':'forwards');
    });
  }

  function heading(sign, entering, delay = 0) {
    const title = $('main h1.display');
    if (!title || title.getBoundingClientRect().bottom < 0) return;
    const text = title.getAttribute('aria-label') || title.textContent;
    title.setAttribute('aria-label',text);
    title.replaceChildren();
    const run = element('run', title);
    run.setAttribute('aria-hidden','true');
    const glyphs = split(run, text);
    wave(glyphs, sign, entering, delay, entering ? 560 : 245, entering ? 27 : 14);
    if (entering) setTimeout(() => {
      if (title.isConnected && run.isConnected) {
        title.textContent = text;
        title.removeAttribute('aria-label');
      }
    }, delay + 580 + glyphs.length * 27);
  }

  // On scroll, only newly visible content moves. No wheel interception or scroll snapping.
  function watchSections() {
    observer?.disconnect();
    if (reduce.matches || !('IntersectionObserver' in window)) return;
    observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        const el = entry.target;
        observer.unobserve(el);
        if (entry.boundingClientRect.top < 0 || reduce.matches) continue;
        if (el.matches('.rule')) {
          el.classList.add('entered');
        } else {
          const stagger = el.matches('.tiles a,li') && el.previousElementSibling &&
            el.previousElementSibling.offsetTop === el.offsetTop ?
            [...el.parentElement.children].indexOf(el) * 48 : 0;
          animate(el, [{opacity:0,transform:move('22px')},{opacity:1,transform:move(0)}],640,glide,stagger);
        }
      }
    }, {rootMargin:'0px 0px 0px 0px'});
    for (const el of all('.rule,.tiles>a,.intro>div,.mascot,.split>*,.story>*,#skills li,.end>div:last-child,.codes>div')) {
      if (el.getBoundingClientRect().top >= innerHeight-1) observer.observe(el);
    }
  }

  function reveal(sign) {
    if (reduce.matches) {
      clearVeil();
      return;
    }
    const duration = 690;
    const lift = sign * Math.min(innerHeight * .12, 220);
    const start = 60;
    const time = 810;
    // The photo and its outlined letters share one transform, so the mask stays aligned.
    for (const node of all('header,main,footer')) {
      animate(node, [{transform:move(lift+'px')},{transform:move(0)}],time,
        'cubic-bezier(.18,.84,.21,1)',start);
    }
    // When travelling back, the upper part of the page is uncovered first.
    heading(sign,true,sign > 0 ? 420 : 265);
    const curtain = sweepEdge(sign,true,duration);
    curtain.finished.then(clearVeil,()=>{});
  }

  let introFrame;
  function skipIntro() {
    if (!veil.classList.contains('welcome')) return;
    cancelAnimationFrame(introFrame);
    for (const effect of effects) effect.cancel();
    clearVeil();
  }

  // The text and the fragments share the same pixel coordinates. Rasterize the
  // final arrangement once, then release only cells which contain lettering.
  function welcome() {
    busy = true;
    veil.classList.add('welcome');
    veil.hidden = false;
    root.classList.add('moving');
    root.classList.remove('starting');
    const canvas = document.createElement('canvas');
    veil.append(canvas);
    const ctx = canvas.getContext('2d',{willReadFrequently:true});
    if (!ctx) return skipIntro();
    const clamp = x => Math.max(0, Math.min(1,x));
    const smooth = x => clamp(x)**2 * (3 - 2*clamp(x));
    const cream = getComputedStyle(root).getPropertyValue('--paper').trim();
    const narrow = innerHeight > innerWidth * .95;
    const phrases = narrow ? [
      ['Hello',.25,.17,.138],['Bonjour',.61,.82,.127],['Ciao',.80,.26,.115],
      ['Hola',.22,.71,.12],['Olá',.83,.64,.097],['Hallå',.21,.34,.098],
      ['Hallo',.64,.09,.092],['Привет',.50,.50,.222]
    ] : [
      ['Hello',.18,.19,.085],['Bonjour',.73,.79,.082],['Ciao',.74,.18,.07],
      ['Hola',.23,.80,.081],['Olá',.90,.46,.053],['Hallå',.105,.54,.05],
      ['Hallo',.47,.14,.052],['Привет',.50,.50,.146]
    ];
    const scale = Math.min(devicePixelRatio || 1, 2, 2200/innerWidth, 2200/innerHeight);
    const w = canvas.width = Math.round(innerWidth*scale);
    const h = canvas.height = Math.round(innerHeight*scale);
    const size = Math.min(w,narrow ? h : 1.94*h);
    ctx.textAlign = 'center';
    ctx.fillStyle = cream;
    function draw(ms) {
      ctx.clearRect(0,0,w,h);
      phrases.forEach(([text,x,y,ratio],i)=>{
        const age = ms-50-i*244;
        if(age<0) return;
        const enter = 1-(1-clamp(age/440))**4;
        const pixels = size*ratio;
        ctx.globalAlpha = enter*(i===7 ? 1 : 1-.81*smooth((age-230)/420));
        ctx.font = '700 '+pixels*(.94+.06*enter)+'px "Lono Text", monospace';
        ctx.fillText(text,x*w,y*h+pixels*(.30+.39*(1-enter)));
      });
      ctx.globalAlpha=1;
    }
    const cells=[];
    const step = Math.max(3,Math.round(Math.sqrt(w*h)/180));
    function breakUp() {
      draw(2550);
      const data=ctx.getImageData(0,0,w,h).data;
      for(let y=0;y<h;y+=step) for(let x=0;x<w;x+=step) {
        let opacity=0;
        for(let j=y;j<Math.min(h,y+step);j++) {
          const end=4*(j*w+Math.min(w,x+step));
          for(let k=4*(j*w+x)+3;k<end;k+=4) opacity+=data[k];
        }
        if(!opacity) continue;
        const center=y>h*.38 && y<h*.62 && x>w*(narrow ? .06:.23) && x<w*(narrow ? .94:.78);
        const delay=center ? 115+310*clamp((x/w-.2)/.6) : 45;
        cells.push({x,y,alpha:opacity/(step*step*255),
          start:delay+Math.random()*150,life:320+Math.random()*315,
          dx:(center?1:Math.sign(x-w/2))*size*(.025+Math.random()*.12),
          dy:-size*(.025+Math.random()*.085)+(y-h/2)*.13,
          drift:(Math.random()-.5)*size*.05});
      }
    }
    let started, released=false;
    function frame(now) {
      if(!veil.classList.contains('welcome')) return;
      started ??= now;
      const ms=now-started;
      if(ms>=3800) return clearVeil();
      if(ms<2550) draw(ms);
      else {
        if(!released) {
          released=true;
          try { breakUp(); } catch { return skipIntro(); }
          for(const node of all('header,main,footer')) {
            animate(node,{transform:[move('19vh'),move(0)]},1040,glide,100);
          }
        }
        const t=ms-2550;
        veil.style.backgroundColor='rgba(13,13,13,'+(1-smooth((t-140)/535))+')';
        ctx.clearRect(0,0,w,h);
        for(const cell of cells) {
          const u=clamp((t-cell.start)/cell.life);
          if(u===1) continue;
          const d=u*(.12+u*.88);
          const side=step*(1-u*u);
          ctx.globalAlpha=cell.alpha*(1-smooth(u));
          ctx.fillRect(cell.x+d*cell.dx,cell.y+d*cell.dy+Math.sin(u*Math.PI)*cell.drift,side,side);
        }
        ctx.globalAlpha=1;
      }
      introFrame=requestAnimationFrame(frame);
    }
    introFrame=requestAnimationFrame(frame);
  }
  veil.addEventListener('click',skipIntro);
  document.addEventListener('keydown',e => {
    if (!veil.classList.contains('welcome')) return;
    if (['Escape','Enter',' ','Tab'].includes(e.key)) {
      if(e.key!=='Tab') e.preventDefault();
      skipIntro();
    }
  });
  reduce.addEventListener('change', () => {
    if (reduce.matches) {
      skipIntro();
      for(const effect of effects) effect.finish();
    }
    watchSections();
  });

  // Canonical HTML links remain usable without JS, for new tabs and for deep links.
  const cache = new Map();
  function getPage(index) {
    if (!cache.has(index)) {
      const request = fetch(pages[index].url, {credentials:'same-origin'})
        .then(async response => {
          if (!response.ok || new URL(response.url).origin !== location.origin) throw Error('Navigation');
          const doc = new DOMParser().parseFromString(await response.text(),'text/html');
          if (!doc.querySelector('main') || !doc.body.classList.contains(pages[index].label.toLowerCase())) {
            throw Error('Unexpected page');
          }
          return doc;
        }).catch(err=>{cache.delete(index);throw err;});
      cache.set(index,request);
    }
    return cache.get(index);
  }

  function destination(anchor) {
    if (!anchor || anchor.target || anchor.hasAttribute('download')) return;
    const url = new URL(anchor.href);
    const index = pageNumber(url);
    if (index >= 0 && !url.search) return {index,url};
  }
  for (const event of ['pointerover','focusin']) {
    document.addEventListener(event,e=>{
      const to = destination(e.target.closest('a[href]'));
      if (to && to.index !== current && !navigator.connection?.saveData) getPage(to.index).catch(()=>{});
    });
  }

  function placePage(doc, index, url, back) {
    observer?.disconnect();
    const main = document.importNode(doc.querySelector('main'),true);
    if (!back) {
      history.replaceState({...history.state, lonoY:scrollY},'',location.href);
      history.pushState({lonoPage:index},'',url);
    }
    document.body.className = doc.body.className;
    $('main').replaceWith(main);
    document.title = doc.title;
    for (const a of all('nav a')) {
      if (pageNumber(new URL(a.href))===index) a.setAttribute('aria-current','page');
      else a.removeAttribute('aria-current');
    }
    current = index;
    const target = url.hash && document.getElementById(url.hash.slice(1));
    const focus = target || main;
    focus.setAttribute('tabindex','-1');
    focus.focus({preventScroll:true});
    focus.addEventListener('blur',()=>focus.removeAttribute('tabindex'),{once:true});
    if (back && Number.isFinite(history.state?.lonoY)) window.scrollTo(0,history.state.lonoY);
    else if (target) target.scrollIntoView({block:'start'});
    else window.scrollTo(0,0);
    watchSections();
  }
  async function navigate({index,url}, back = false) {
    busy = true;
    const sign = index > current ? 1 : -1;
    const load = getPage(index);
    const withMotion = !reduce.matches;
    try {
      if (withMotion) {
        veil.hidden = false;
        root.classList.add('moving');
        heading(sign,false);
        animate($('main'),{transform:[move(0),move(-sign*4+'vh')]},475,sweep,0,'forwards');
        sweepEdge(sign,false,535);
        const word = element('word',words);
        wave([dot,...split(word,pages[index].label)],sign,true,264,325,18);
      }
      const [doc] = await Promise.all([
        Promise.race([load,wait(4000).then(()=>{throw Error('Timed out');})]),
        wait(withMotion ? 690 : 0)
      ]);
      if (withMotion && !reduce.matches) {
        wave([dot,...all('.glyph',words)],sign,false,0,245,18);
        await wait(130);
      }
      placePage(doc,index,url,back);
      reveal(sign);
    } catch {
      clearVeil();
      if (back) location.reload();
      else location.assign(url.href);
    }
  }
  if ('scrollRestoration' in history) history.scrollRestoration='manual';
  document.addEventListener('click', e=>{
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const to = destination(e.target.closest('a[href]'));
    if (!to) return;
    e.preventDefault();
    if (busy) return;
    if (to.index === current) {
      if (to.url.hash) location.hash=to.url.hash;
      else {
        if (location.hash) history.replaceState(history.state,'',to.url);
        window.scrollTo({top:0,behavior:reduce.matches?'instant':'smooth'});
      }
      return;
    }
    navigate(to);
  });
  window.addEventListener('popstate',()=>{
    const url = new URL(location.href);
    const index = pageNumber(url);
    if (index === current && !busy) return;
    if (index < 0 || busy) { location.reload(); return; }
    navigate({url,index},true);
  });
  if (root.classList.contains('starting') && !reduce.matches) welcome();
  else if (!reduce.matches && !location.hash) heading(1,true);
  watchSections();
})();
