(() => {
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const io = (cb, opt) => new IntersectionObserver((es) => es.forEach(cb), opt);
  const hdr = $('[data-hdr]');
  const onScroll = () => hdr.classList.toggle('solid', scrollY > 24);
  onScroll();
  addEventListener('scroll', onScroll, { passive: true });
  const burger = $('.burger');
  const menu = $('#menu');
  burger?.addEventListener('click', () => {
    const open = burger.getAttribute('aria-expanded') !== 'true';
    burger.setAttribute('aria-expanded', open);
    menu.hidden = !open;
    hdr.classList.toggle('open', open);
    document.body.style.overflow = open ? 'hidden' : '';
  });
  const phone = matchMedia('(max-width: 760px)').matches, wait = (ms) => new Promise((r) => { setTimeout(r, ms); });
  const net = navigator.connection, thrift = !!net && (net.saveData || /2g/.test(net.effectiveType || ''));
  const late = (im) => { const u = im && im.getAttribute('data-src'); if (u) { const t = im.getAttribute('data-srcset'); im.removeAttribute('data-src'); if (t) im.srcset = t; im.src = u; } return im; };
  const got = (im) => new Promise((r) => { if (im.complete && im.currentSrc) r(); else ['load', 'error'].forEach((k) => im.addEventListener(k, r, { once: true })); });
  const lqOf = (im) => im.style.getPropertyValue('--lq'), hiddenPic = (im) => getComputedStyle(im).display === 'none';
  const isSmall = (im) => im.currentSrc.includes('/media/m/'), whole = (im) => { im.removeAttribute('srcset'); im.removeAttribute('sizes'); };
  const fullOf = new Map($$('main img').map((im) => [im, new URL(im.getAttribute('src') || im.dataset.src || '', document.baseURI).href]));
  const cover = (im) => { const on = $('img.on', im.parentElement); if (lqOf(im) && (!on || on === im)) im.parentElement.style.background = `url("${fullOf.get(im)}") center / cover no-repeat, ${lqOf(im)} center / cover no-repeat`; };
  const swap = async (im) => { const p = new Image(); p.fetchPriority = 'low'; p.src = fullOf.get(im); await p.decode(); whole(im); im.src = p.src; delete im.dataset.again; };
  const rescue = (im) => {
    const u = fullOf.get(im), small = isSmall(im), ratio = /viewBox=%22([\d .]+)%22/.exec(lqOf(im));
    if (!u || im.dataset.again === 'lost') return;
    whole(im);
    if (!im.dataset.again) { im.dataset.again = '1'; im.src = small ? u : `${u}?again`; return; }
    im.dataset.again = 'lost'; [8, 30, 90].forEach((s) => wait(s * 1000).then(() => { if (im.dataset.again === 'lost') swap(im).catch(() => {}); }));
    im.src = `data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%22${ratio ? ratio[1] : '0 0 16 9'}%22/%3E`;
    if (hiddenPic(im)) cover(im);
  };
  $$('main img').forEach((im) => {
    im.addEventListener('error', () => rescue(im)); if (im.complete && im.currentSrc && !im.naturalWidth) rescue(im);
    const o = io((e) => { if (e.isIntersecting) { o.disconnect(); wait(1500).then(() => { if (hiddenPic(im)) cover(im); }); } }); o.observe(im.parentElement);
  });
  const opened = Promise.race([document.readyState === 'complete' || new Promise((r) => { addEventListener('load', r, { once: true }); }), wait(15000)]);
  const speed = () => {
    let n = 0, busy = 0, to = 0;
    performance.getEntriesByType('resource').filter((e) => e.transferSize > 0 && e.encodedBodySize > 0).map((e) => [e.responseStart, e.responseEnd, e.encodedBodySize]).sort((x, y) => x[0] - y[0])
      .forEach(([x, y, k]) => { n += k; busy += Math.max(0, y - Math.max(x, to)); to = Math.max(to, y); });
    return n > 40000 && busy > 0 ? n / 1.024 / busy : Infinity;
  };
  const saving = !!net && net.saveData, quick = (min) => { const v = speed(); return !saving && v > min && v < Infinity; };
  const quiet = !phone ? Promise.resolve() : (async () => {
    await opened;
    if (thrift) return;
    const all = $$('main img').filter((x) => x.offsetParent), q = [...all.filter((x) => !x.dataset.src), ...all.filter((x) => x.dataset.src)];
    const work = async () => { for (let im = q.shift(); im; im = q.shift()) { late(im); if (!im.complete && quick(400)) whole(im); im.loading = 'eager'; if (!(await Promise.race([got(im).then(() => 1), wait(20000)]))) rescue(im); } };
    await Promise.race([Promise.all([work(), work(), work()]), wait(30000)]);
  })();
  if (!phone) $$('img[data-src]').forEach((im) => {
    const o = io((e) => { if (!e.isIntersecting) return; o.disconnect(); const first = $('img:not([data-src])', im.parentElement); (first ? got(first) : quiet).then(() => late(im)); }, { rootMargin: '400px 0px' });
    o.observe(im);
  });
  const tooSlow = (kB, sec) => phone && kB / speed() > sec;
  let in3d = 0, front = 0;
  const seen3d = () => $$('[data-demo3d], [data-anat], [data-p3], [data-epm]').some((x) => { const r = x.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight; });
  const go3d = !phone ? quiet : opened.then(() => (speed() > 400 ? 0 : quiet.then(async () => { for (let i = 0; i < 20 && !seen3d() && (front || i < 2); i++) await wait(200); })));
  const running = [], track = (p) => { const end = () => { in3d--; }; running.push(p); in3d++; p.then(end, end); return p; };
  if (phone && !saving) opened.then(() => (quick(400) ? 0 : quiet)).then(() => {
    const todo = new Set(), FAR = 700; let busy = 0, grace = 4;
    const away = (im) => { const r = im.getBoundingClientRect(); return Math.max(0, r.top - innerHeight, -r.bottom) + (getComputedStyle(im).opacity === '0' ? 1 : 0); };
    const first = () => [...todo].map((x) => [away(x), x]).sort((a, b) => a[0] - b[0])[0];
    const sharpen = async () => {
      if (busy > 1 || !todo.size) return;
      busy++;
      try {
        for (let i = 0; i < 40 && todo.size && (seen3d() ? in3d || grace-- > 0 : in3d && first()[0] > 1); i++) await wait(500);
        if (!todo.size) throw 0;
        const [far, im] = first(); todo.delete(im);
        const r = im.getBoundingClientRect(), need = Math.max(r.width, r.height * im.naturalWidth / im.naturalHeight) * devicePixelRatio;
        if (far > FAR + 1) near.observe(im); else if (isSmall(im) && need > 800 * 1.1) { const f = far < 1 ? 1 : 0; front += f; await swap(im).finally(() => { front -= f; }); }
      } catch (e) {  }
      busy--; sharpen();
    };
    const near = io((e) => { if (e.isIntersecting) { const im = e.target; near.unobserve(im); got(im).then(() => { todo.add(im); sharpen(); }); } }, { rootMargin: `${FAR}px 0px` });
    $$('main img:not(.d3-poster)').forEach((im) => { if (!im.complete || !im.currentSrc || isSmall(im)) near.observe(im); });
  });
  const calm = !phone ? quiet : Promise.all([quiet, go3d]).then(() => wait(300)).then(() => Promise.race([Promise.allSettled(running), wait(15000)]));
  if (phone && window.FontFace) calm.then(async () => {
    if (thrift) return;
    const css = $('link[rel=stylesheet]').href, face = (fam, f, weight) => new FontFace(fam, `url(${new URL(`../fonts/${f}.woff2`, css).href})`, { weight, display: 'swap' });
    const main = await Promise.allSettled([face('Inter', 'inter-400', '400'), face('Inter', 'inter-500', '500'), face('Inter', 'inter-600', '600 800')].map((f) => f.load()));
    main.forEach((r) => r.value && document.fonts.add(r.value)); document.fonts.add(face('Inter Display', 'inter-display-400', '400')); document.fonts.add(face('Inter Display', 'inter-display-500', '500 800'));
  });
  const vsrc = (v) => (phone && (quick(200) ? v.dataset.srcX : v.dataset.srcM)) || v.dataset.src;
  $$('video.over').forEach((v) => {
    const on = () => v.classList.add('on');
    if (v.requestVideoFrameCallback) v.requestVideoFrameCallback(on); else v.addEventListener('playing', on, { once: true });
    v.addEventListener('error', () => { v.classList.remove('on'); if (phone && v.dataset.srcM) { v.removeAttribute('data-src-m'); v.src = v.dataset.src; v.play().catch(() => {}); } });
  });
  const vids = $$('video[data-src]:not(.hero-bg)');
  const loader = io((e) => {
    if (!e.isIntersecting) return;
    const v = e.target;
    if (!v.src) { v.src = vsrc(v); v.load(); }
    loader.unobserve(v);
  }, { rootMargin: '400px 0px' });
  const player = io((e) => {
    const v = e.target;
    if (e.isIntersecting && !reduced) { if (!v.src) v.src = vsrc(v); v.play().catch(() => {}); }
    else v.pause();
  }, { threshold: 0.25 });
  quiet.then(() => vids.forEach((v) => { if (!reduced) loader.observe(v); player.observe(v); }));
  const heroV = $('.hero-bg');
  if (heroV && !reduced) calm.then(() => {
    if (phone && (thrift || tooSlow(560, 12))) return;
    heroV.src = vsrc(heroV);
    io((e) => (e.isIntersecting ? heroV.play().catch(() => {}) : heroV.pause()), { threshold: 0.05 }).observe(heroV);
  });
  if (/[?&]check\b/.test(location.search)) import(new URL('../js/check.js', $('link[rel=stylesheet]').href).href).then((m) => m.default()).catch(console.error);
  const film = $('#film');
  const fv = film && $('video', film);
  let last = null;
  const closeFilm = () => { fv.pause(); fv.removeAttribute('src'); fv.load(); film.hidden = true; document.body.style.overflow = ''; last?.focus(); };
  $$('[data-film]').forEach((b) => b.addEventListener('click', () => {
    last = b;
    const d = b.dataset;
    fv.poster = (phone && d.posterM) || d.poster || '';
    fv.src = (phone && d.filmM) || d.film;
    film.hidden = false;
    document.body.style.overflow = 'hidden';
    fv.play().catch(() => {});
    $('.film-x', film).focus();
  }));
  fv?.addEventListener('error', () => { const full = last && last.dataset.film; if (full && !film.hidden && !fv.src.endsWith(full.replace(/^(\.\.\/)+/, ''))) { fv.src = full; fv.play().catch(() => {}); } });
  film?.addEventListener('click', (e) => { if (e.target === film || e.target.classList.contains('film-x')) closeFilm(); });
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && film && !film.hidden) closeFilm(); });
  if (!reduced && 'animate' in Element.prototype) {
    const groups = ['.split > *', '.abil', '.steps > li', '.tech2-l > a', '.track > li', '.mode > *', '.apps > li', '.film-cards > *', '.duo > *', '.pipe > li', '.areas > li', '.roles > li', '.coop > *', '.parts > *', '.variants > *', '.feats > li'];
    const seen = new WeakSet();
    const rv = io((e) => {
      const el = e.target;
      if (!seen.has(el)) { seen.add(el); if (e.boundingClientRect.top < innerHeight) { rv.unobserve(el); return; } }
      if (!e.isIntersecting) return;
      rv.unobserve(el);
      if (e.boundingClientRect.top < innerHeight * 0.7) return;
      const i = [...el.parentElement.children].indexOf(el);
      el.animate([{ opacity: 0, transform: 'translateY(16px)' }, { opacity: 1, transform: 'none' }], { duration: 620, delay: Math.min(i, 5) * 60, easing: 'cubic-bezier(.2,.7,.2,1)', fill: 'backwards' });
    });
    groups.forEach((sel) => $$(sel).forEach((el) => rv.observe(el)));
  }
  let gl, spare = null;
  const take = () => { const c = spare; spare = null; return c || undefined; };
  const can3d = () => {
    if (gl) return gl;
    const probe = (o) => { try { const c = document.createElement('canvas'), x = c.getContext('webgl2', { alpha: true, antialias: true, powerPreference: 'high-performance', ...o }); if (!x) return ''; const i = x.getExtension('WEBGL_debug_renderer_info'), who = i ? String(x.getParameter(i.UNMASKED_RENDERER_WEBGL)) : ''; if (!/swiftshader|llvmpipe|software|basic render/i.test(who)) { spare = c; setTimeout(() => ['EXT_color_buffer_float', 'WEBGL_clip_cull_distance', 'OES_texture_float_linear', 'EXT_color_buffer_half_float', 'KHR_parallel_shader_compile'].forEach((n) => x.getExtension(n)), 30); return 'ok'; } x.getExtension('WEBGL_lose_context')?.loseContext(); return 'slow'; } catch { return ''; } };
    gl = probe({ failIfMajorPerformanceCaveat: true }) || (probe() ? 'slow' : 'none');
    return gl;
  };
  if (phone && $('[data-demo3d], [data-p3], [data-epm][data-mod], [data-anat][data-mod]')) opened.then(() => { if (!thrift) can3d(); });
  const abs = (u) => new URL(u, document.baseURI).href;
  const warm = (mod, base, files) => {
    const add = (rel, href, as) => { const l = document.createElement('link'); l.rel = rel; l.href = href; if (as) { l.as = as; l.crossOrigin = 'anonymous'; } document.head.appendChild(l); };
    ['three/v3d.js', 'hint3d.js', 'guard3d.js', 'env3d.js', 'demo3d.js'].forEach((f) => (f !== 'demo3d.js' || /anat3d/.test(mod)) && add('modulepreload', new URL(f, mod).href));
    add('modulepreload', mod);
    const z = typeof DecompressionStream === 'function', m = phone && z;
    files.forEach(([full, small]) => (m ? [...small, '../env-m.rz'] : full).forEach((f) => add('preload', base + (z ? f.replace('.bin', '.rz') : f), 'fetch')));
  };
  const fetcher = (sizes, want, { onProgress, onRetry, onStall }) => {
    const jobs = new Map(), got = new Map(), need = new Set(want); let held = [], last = 0;
    const tell = () => { let a = 0, b = 0; need.forEach((n) => { const [raw, net] = sizes[n] || [1, 0]; a += net * Math.min(1, (got.get(n) || 0) / raw); b += net; }); onProgress(b ? a / b : 0); };
    const pull = async (url, n) => {
      let parts = [], len = 0, best = 0, miss = 0;
      for (;;) {
        const ac = new AbortController(); let part = true; last = Math.max(last, performance.now());
        const dog = setInterval(() => { if (document.hidden) last = performance.now(); else if (performance.now() - last > 10000) ac.abort(); }, 500);
        try {
          const res = await fetch(url, { signal: ac.signal, headers: len ? { Range: `bytes=${len}-` } : {} });
          if (!res.ok) throw Object.assign(new Error(`${url} ${res.status}`), { gone: true });
          if (res.status !== 206) { parts = []; len = 0; }
          part = !res.headers.get('content-encoding');
          const add = (v) => { parts.push(v); len += v.length; if (len > best) { best = len; miss = 0; last = performance.now(); got.set(n, best); tell(); } };
          if (res.body) { const rd = res.body.getReader(); for (;;) { const { done, value } = await rd.read(); if (done) break; add(value); } } else add(new Uint8Array(await res.arrayBuffer()));
          const out = new Uint8Array(len); let at = 0; for (const p of parts) { out.set(p, at); at += p.length; }
          return out;
        } catch (e) {
          const quietNet = ac.signal.aborted || navigator.onLine === false; miss++;
          if (e.gone || (!quietNet && miss > 1)) { need.delete(n); throw e; }
          if (!part) { parts = []; len = 0; }
          if (miss > 1) { await new Promise((r) => { held.push(r); if (held.length === 1) onStall(); }); miss = 0; last = performance.now(); } else { onRetry(); if (!ac.signal.aborted) await wait(1000); }
        } finally { clearInterval(dog); }
      }
    };
    return {
      get: (url) => { const n = url.split('/').pop(); if (!jobs.has(n)) { need.add(n); const p = pull(url, n); p.catch(() => {}); jobs.set(n, p); } return jobs.get(n); },
      resume: () => { const h = held; held = []; h.forEach((r) => r()); },
    };
  };
  const d3 = $('[data-demo3d]');
  if (d3) {
    const steps = $$('.d3-steps li', d3), ph = $('[data-phase]', d3), map = JSON.parse(d3.dataset.map || '{}');
    const note = $('[data-still]', d3), btn = $('[data-open]', d3);
    const bar = $('[data-progress]', d3), word = $('[data-load]', d3), zip = typeof DecompressionStream === 'function', small = phone && zip;
    let api = null, why = '', net3 = null;
    const still = (w) => {
      why = w; d3.classList.remove('ready', 'loading'); d3.classList.add('is-still');
      note.textContent = note.dataset[w].replace('{mb}', small ? '0.3' : '0.9'); btn.hidden = w === 'none'; btn.textContent = btn.dataset[{ fail: 'retry', net: 'more' }[w] || 'open'];
      ph.textContent = ''; steps.forEach((li) => li.classList.remove('on'));
      const im = $('.d3-poster', d3); if (phone && !saving) got(im).then(() => isSmall(im) && swap(im)).catch(() => {});
    };
    const open = async (force) => {
      d3.classList.remove('is-still');
      if (api) { d3.classList.add('ready'); api.resume(); return; }
      d3.classList.add('loading');
      try {
        const mod = abs(d3.dataset.mod), base = abs(d3.dataset.base), code = ['three/v3d.js', 'hint3d.js', 'guard3d.js', 'env3d.js', 'demo3d.js'], bin = zip ? 'rz' : 'bin';
        const data = small ? ['clip-m.rz', '../env-m.rz'] : [`robot.${bin}`, `clip.${bin}`, 'robot.json', 'clip.json', 'hull.json'];
        net3 = fetcher(JSON.parse(d3.dataset.kb), [...code, ...data, ...(small ? ['robot-m.rz'] : [])].map((f) => f.split('/').pop()), {
          onProgress: (x) => { const p = Math.round(x * 100); bar.style.transform = `scaleX(${0.03 + 0.97 * x})`; word.textContent = `${word.dataset.load} ${p}%`; },
          onRetry: () => { word.textContent = word.dataset.again; }, onStall: () => still('net'),
        });
        const js = code.map((f) => new URL(f, mod).href); data.forEach((f) => net3.get(new URL(f, base).href));
        await Promise.all(js.map((u) => net3.get(u)));
        api = await (await import(mod)).mount(d3, {
          base, force, get: net3.get, canvas: take(), labels: { play: d3.dataset.playL, pause: d3.dataset.pauseL }, onStop: (w) => still(w),
          onPhase: (p, k) => { const x = map[p]; ph.textContent = x ? x[0] : ''; const s = k >= 0 ? k : x ? x[1] : -1; steps.forEach((li, i) => li.classList.toggle('on', s === i)); },
        });
      } catch (err) { still('fail'); console.error(err); }
    };
    const more = () => { d3.classList.remove('is-still'); d3.classList.add('loading'); why = ''; net3.resume(); };
    btn.addEventListener('click', () => (why === 'fail' ? location.reload() : why === 'net' ? more() : open(true)));
    addEventListener('online', () => { if (why === 'net') more(); });
    const o = io((e) => { if (!e.isIntersecting) return; o.disconnect(); const g = can3d(); if (g !== 'ok') still(g); else if (thrift || tooSlow(280, 15)) still('save'); else track(open(false)); }, { rootMargin: '500px 0px' });
    go3d.then(() => o.observe(d3));
  }
  const toc = $$('.note-toc a');
  if (toc.length) {
    const secs = toc.map((x) => $(x.getAttribute('href')));
    const mark = () => { let k = 0; secs.forEach((s, i) => { if (s.getBoundingClientRect().top < innerHeight * 0.35) k = i; }); toc.forEach((x, i) => x.classList.toggle('on', i === k)); };
    addEventListener('scroll', mark, { passive: true }); mark();
  }
  $$('[data-calc]').forEach((w) => {
    const q = (k) => $(`[data-k=${k}]`, w), up = () => {
      const e = +q('e').value, c = +q('c').value, v = Math.sqrt(48 * 48 + (2 * e) / (c / 1000));
      $('[data-e]', w).textContent = `${e} J`; $('[data-c]', w).textContent = `${c} mF`; $('[data-v]', w).textContent = `${v.toFixed(1)} V`;
    };
    $$('input', w).forEach((x) => x.addEventListener('input', up)); up();
  });
  $$('[data-chart]').forEach((ch) => {
    const d = JSON.parse(ch.dataset.chart), NS = 'http://www.w3.org/2000/svg', tip = document.createElement('div'); tip.className = 'c-tip'; tip.hidden = true; ch.append(tip);
    const fx = (v) => String(+v.toFixed(Math.abs(d.x[1] - d.x[0]) > 20 ? 0 : 2));
    $$('svg', ch).forEach((svg) => {
      const [l, r, t, b] = svg.dataset.px.split(' ').map(Number), [y0, y1] = svg.dataset.y.split(' ').map(Number), g = $('.c-hov', svg), W = svg.viewBox.baseVal.width;
      const dots = d.s.map(([, c]) => { const o = document.createElementNS(NS, 'circle'); o.setAttribute('r', 4.5); o.setAttribute('class', `c-fill ${c}`); g.append(o); return o; });
      const off = () => { g.setAttribute('hidden', ''); g.style.display = 'none'; tip.hidden = true; }; off();
      svg.addEventListener('pointermove', (e) => {
        const box = svg.getBoundingClientRect(), k = W / box.width, x = (e.clientX - box.left) * k; if (x < l - 12 || x > r + 12) return off();
        const v = d.x[0] + ((Math.min(r, Math.max(l, x)) - l) / (r - l)) * (d.x[1] - d.x[0]), near = d.s.map(([, , q]) => q.reduce((m, p) => (Math.abs(p[0] - v) < Math.abs(m[0] - v) ? p : m), q[0]));
        const at = near.reduce((m, p) => (Math.abs(p[0] - v) < Math.abs(m[0] - v) ? p : m), near[0])[0], px = l + ((at - d.x[0]) / (d.x[1] - d.x[0])) * (r - l), step = (d.x[1] - d.x[0]) / 25;
        g.removeAttribute('hidden'); g.style.display = ''; $('.c-cross', g).setAttribute('transform', `translate(${px} 0)`); tip.replaceChildren();
        const p = document.createElement('p'); p.textContent = `${d.n}：${fx(at)}`.replace(document.documentElement.lang === 'en' ? '：' : '\0', ': '); tip.append(p);
        near.forEach((q, i) => { const ok = Math.abs(q[0] - at) <= step && q[1] >= y0 && q[1] <= y1; dots[i].style.display = ok ? '' : 'none'; if (!ok) return; dots[i].setAttribute('cx', px); dots[i].setAttribute('cy', b - ((q[1] - y0) / (y1 - y0)) * (b - t)); const row = document.createElement('div'), m = document.createElement('i'), n = document.createElement('span'), z = document.createElement('b'); m.className = d.s[i][1]; n.textContent = d.s[i][0]; z.textContent = `${+q[1].toFixed(Math.abs(y1 - y0) < 1 ? 3 : 1)}${d.u}`; row.append(m, n, z); tip.append(row); });
        tip.hidden = false; const tx = px / k, half = tip.offsetWidth; tip.style.left = `${Math.max(0, Math.min(box.width - half, tx + 14 + half > box.width ? tx - half - 14 : tx + 14))}px`; tip.style.top = `${t / k + 6}px`;
      });
      svg.addEventListener('pointerleave', off);
    });
  });
  $$('[data-cite]').forEach((b) => b.addEventListener('click', async () => {
    const pre = $('pre', b.parentElement);
    try { await navigator.clipboard.writeText(pre.textContent); b.classList.add('ok'); b.textContent = '✓'; setTimeout(() => { b.textContent = b.dataset.cite; b.classList.remove('ok'); }, 1600); } catch { getSelection().selectAllChildren(pre); }
  }));
  $$('[data-p3]').forEach((w) => {
    const btns = $$('[data-set]', w), note = $('[data-note]', w); let api = null;
    const show = (m) => { w.dataset.mode = m; late($('.p3-' + m, w)); btns.forEach((x) => x.setAttribute('aria-pressed', x.dataset.set === m)); note.textContent = note.dataset[m]; };
    btns.forEach((b) => b.addEventListener('click', () => { if (api && w.classList.contains('has3d')) api.set(b.dataset.set); else show(b.dataset.set); }));
    const o = io(async (e) => {
      if (!e.isIntersecting) return;
      o.disconnect();
      try {
        if (can3d() !== 'ok' || thrift || tooSlow(190, 40)) return w.classList.add('no3d');
        const mod = abs(w.dataset.mod), base = abs(w.dataset.base), key = w.dataset.p3; warm(mod, base, [[[`${key}.bin`, `${key}.json`], [`${key}-m.rz`]]]);
        api = await track((async () => (await import(mod)).mount(w, { base, key, canvas: take(), mode: w.dataset.mode, onMode: show }))());
      } catch (err) { console.error(err); w.classList.add('no3d'); }
    }, { rootMargin: '500px 0px' });
    go3d.then(() => o.observe(w));
  });
  $$('[data-epm]').forEach((w) => {
    const label = $('.epm-state', w);
    const note = $('.epm-note', w);
    let api = null;
    if (w.dataset.mod && 'IntersectionObserver' in window) {
      const o = new IntersectionObserver(async (es) => {
        if (!es.some((x) => x.isIntersecting)) return;
        o.disconnect();
        try {
          if (can3d() !== 'ok' || thrift || tooSlow(160, 40)) return;
          const mod = abs(w.dataset.mod), base = abs(w.dataset.base); warm(mod, base, [[['foot.bin', 'foot.json'], ['foot-m.rz']]]);
          api = await track((async () => (await import(mod)).mount(w, { base, canvas: take(), state: w.dataset.state }))());
        } catch (err) { console.error(err); }
      }, { rootMargin: '400px 0px' });
      go3d.then(() => o.observe(w));
    }
    $$('[data-set]', w).forEach((b) => b.addEventListener('click', () => {
      const s = b.dataset.set;
      if (w.dataset.state === s) return;
      w.dataset.state = s;
      if (api) api.set(s);
      $$('[data-set]', w).forEach((x) => x.setAttribute('aria-pressed', x === b));
      label.textContent = label.dataset[s];
      note.textContent = note.dataset[s === 'on' ? 'noteOn' : 'noteOff'];
      w.classList.remove('flash'); void w.offsetWidth; w.classList.add('flash');
    }));
  });
  $$('[data-var-list]').forEach((ul) => {
    const fig = ul.parentElement.querySelector('[data-vars]'); if (!fig) return;
    const imgs = $$('img', fig), lis = $$('li', ul);
    const set = (i) => { late(imgs[i]); lis.forEach((l, k) => l.classList.toggle('on', k === i)); imgs.forEach((im, k) => im.classList.toggle('on', k === i)); if (hiddenPic(imgs[i])) cover(imgs[i]); fig.dataset.on = String(i); };
    const hover = ul.dataset.varList === 'hover' && matchMedia('(hover: hover)').matches;
    lis.forEach((l, i) => { l.addEventListener('click', () => set(i)); if (hover) l.addEventListener('pointerenter', () => set(i)); l.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); set(i); } }); });
    fig.dataset.on = '0';
  });
  $$('[data-anat]').forEach((a) => {
    const spots = $$('.spot', a);
    const items = $$('.anat-list li', a);
    let api = null;
    const set = (i, fly) => { spots.forEach((s, k) => s.classList.toggle('on', k === i)); items.forEach((s, k) => s.classList.toggle('on', k === i)); if (fly && api) api.select(i); };
    spots.forEach((s, i) => s.addEventListener('click', () => set(i, true)));
    items.forEach((s, i) => $('button', s).addEventListener('click', () => set(i, true)));
    if (a.dataset.mod && 'IntersectionObserver' in window) {
      const o = new IntersectionObserver(async (es) => {
        if (!es.some((x) => x.isIntersecting)) return;
        o.disconnect();
        try {
          if (can3d() !== 'ok' || thrift || tooSlow(250, 40)) return;
          const mod = abs(a.dataset.mod), base = abs(a.dataset.base); warm(mod, base, [[['robot.bin', 'robot.json', 'clip.json'], []]]);
          api = await track((async () => (await import(mod)).mount(a, { base, canvas: take() }))());
        } catch (err) { console.error(err); }
      }, { rootMargin: '400px 0px' });
      go3d.then(() => o.observe(a));
    }
    set(0);
  });
  const fbtn = $$('.filters button'), entries = $$('.entry'), moreLi = $('.log-more');
  if (entries.length) {
    let open = entries.length <= 10;
    const apply = () => {
      const f = $('.filters button[aria-pressed="true"]')?.dataset.f || 'all';
      entries.forEach((e, i) => { e.hidden = f !== 'all' ? e.dataset.tag !== f : !open && i >= 8; });
      if (moreLi) moreLi.hidden = open || f !== 'all';
    };
    fbtn.forEach((b) => b.addEventListener('click', () => { fbtn.forEach((x) => x.setAttribute('aria-pressed', x === b)); apply(); }));
    moreLi && $('button', moreLi).addEventListener('click', () => { open = true; apply(); });
    apply();
  }
  $$('[data-copy]').forEach((b) => b.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(b.dataset.copy); } catch { const t = document.createElement('textarea'); t.value = b.dataset.copy; document.body.append(t); t.select(); document.execCommand('copy'); t.remove(); }
    const txt = b.textContent; b.textContent = b.dataset.done; b.classList.add('ok');
    setTimeout(() => { b.textContent = txt; b.classList.remove('ok'); }, 1600);
  }));
  const form = $('[data-form]');
  if (form) {
    const want = new URLSearchParams(location.search).get('t');
    const pre = want && $(`input[data-k="${CSS.escape(want)}"]`, form);
    if (pre) pre.checked = true;
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const d = Object.fromEntries(new FormData(form));
      const err = $('.form-err', form);
      const okEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email || '');
      form.elements.namedItem('name').classList.toggle('bad', !d.name?.trim());
      form.elements.namedItem('email').classList.toggle('bad', !okEmail);
      if (!d.name?.trim() || !okEmail) { err.textContent = err.dataset.msg; return; }
      err.textContent = '';
      const labels = $$('label', form).reduce((m, l) => { const i = $('input,textarea', l); if (i && i.name && i.type !== 'radio') m[i.name] = l.firstChild.textContent.trim(); return m; }, {});
      const lines = ['name', 'org', 'email', 'phone'].filter((k) => d[k]).map((k) => `${labels[k]}：${d[k]}`);
      lines.push(`${$('legend', form).textContent}：${d.type}`, '', d.msg || '');
      const subject = `${form.dataset.subject}｜${d.type}｜${d.name}${d.org ? '（' + d.org + '）' : ''}`;
      const after = $('[data-after]', form);
      if (after) { $('[data-copy-msg]', after).dataset.copy = `${subject}\n${lines.join('\n')}`; after.hidden = false; }
      location.href = `mailto:${form.dataset.to}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(lines.join('\n'))}`;
    });
  }
})();
