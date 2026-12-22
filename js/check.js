export default async function check() {
  const en = !document.documentElement.lang.startsWith('zh'), T = (z, e) => (en ? e : z);
  const box = document.createElement('pre');
  box.style.cssText = 'position:fixed;left:0;right:0;bottom:0;z-index:99;margin:0;padding:10px 12px;max-height:52vh;overflow:auto;background:#fff;color:#111;font:12px/1.5 ui-monospace,monospace;white-space:pre-wrap;word-break:break-all;box-shadow:0 -2px 16px rgba(0,0,0,.35)';
  document.body.appendChild(box);
  const errs = []; addEventListener('error', (e) => { if (e.message) errs.push(e.message); });
  let who = navigator.userAgent;
  try { const h = await navigator.userAgentData.getHighEntropyValues(['model', 'platformVersion', 'fullVersionList']); who = `${h.model || '?'} · ${h.platform} ${h.platformVersion}\n${h.fullVersionList.map((x) => `${x.brand} ${x.version}`).filter((x) => !/not/i.test(x)).join(' · ')}`; } catch (e) {  }
  let gpu = T('不支持', 'none');
  try { const g = document.createElement('canvas').getContext('webgl2'), i = g.getExtension('WEBGL_debug_renderer_info'); gpu = i ? g.getParameter(i.UNMASKED_RENDERER_WEBGL) : 'webgl2'; g.getExtension('WEBGL_lose_context')?.loseContext(); } catch (e) {  }
  const px = new Map(), wide = (im) => {
    const u = im.currentSrc; if (!px.has(u)) { px.set(u, 0); const m = new Image(); m.onload = () => px.set(u, m.naturalWidth); m.src = u; }
    const r = im.getBoundingClientRect(), need = Math.round(Math.max(r.width, r.height * im.naturalWidth / im.naturalHeight) * devicePixelRatio), have = px.get(u);
    return !have || !need || u.endsWith('.svg') ? '' : ` · ${T('有', 'has')} ${have} ${T('要', 'needs')} ${need}${need > have * 1.15 ? T(' 偏糊', ' soft') : ''}`;
  };
  const state = (im) => {
    const css = getComputedStyle(im), name = (im.currentSrc || im.getAttribute('src') || im.getAttribute('data-src') || '').split('/media/').pop().split('media/').pop().slice(0, 34);
    if (css.display === 'none') return [T('被隐藏', 'hidden'), name];
    if (im.dataset.again === 'lost') return [T('失败，已换预览', 'failed'), name];
    if (im.complete && im.naturalWidth > 1) { const e = performance.getEntriesByName(im.currentSrc).pop(); return [T('已到', 'ok'), `${name}${e ? ` ${Math.round(e.encodedBodySize / 1024)} kB ${Math.round(e.duration)} ms` : ''}${wide(im)}`]; }
    return [im.currentSrc ? T('在下', 'loading') : T('还没开始', 'waiting'), name];
  };
  const three = () => {
    const w = document.querySelector('[data-demo3d], [data-anat][data-mod], [data-p3], [data-epm][data-mod]'); if (!w) return '';
    const st = /\b(ready|has3d)\b/.test(w.className) ? T('已动起来', 'running') : w.classList.contains('is-still') ? w.querySelector('[data-still]').textContent : w.classList.contains('loading') ? w.querySelector('[data-load]').textContent : T('没开始', 'not started');
    const f = performance.getEntriesByType('resource').filter((e) => /3d\/[^/]+\.(rz|bin|json)$|env-m\.rz$|js\/.*(3d|v3d)\.js$/.test(e.name) && e.encodedBodySize > 0 && e.transferSize > 0);
    const cv = w.querySelector('canvas');
    return `\n${T('三维', '3D')} ${st}${w.dataset.lvl ? ` · ${T('画面', 'canvas')} ${cv ? cv.width : '?'} ${T('要', 'needs')} ${cv ? Math.round(cv.clientWidth * devicePixelRatio) : '?'}` : ''}${f.map((e) => `\n  ${e.name.split('/').pop()} ${Math.round(e.encodedBodySize / 1024)} kB · ${T('等', 'wait')} ${Math.round(e.responseStart - e.startTime)} ms · ${T('下', 'get')} ${Math.round(e.responseEnd - e.responseStart)} ms`).join('')}`;
  };
  const tick = () => {
    const all = [...document.querySelectorAll('main img')], n = {}; all.forEach((im) => { const k = state(im)[0]; n[k] = (n[k] || 0) + 1; });
    const now = all.filter((im) => { const r = im.getBoundingClientRect(); return r.width > 40 && r.bottom > 0 && r.top < innerHeight; }).map((im) => { const [k, v] = state(im); return `  ${k}  ${v}${im.classList.contains('on') ? '  ←' : ''}`; });
    const c = navigator.connection || {}, hv = document.querySelector('.hero-bg');
    box.textContent = `${who}\n${T('网络', 'net')} ${c.effectiveType || '?'} ${c.downlink || '?'} Mbit/s${c.saveData ? T(' 省流量', ' save-data') : ''} · ${T('屏', 'screen')} ${innerWidth}×${innerHeight} @${devicePixelRatio}\n${T('显卡', 'gpu')} ${gpu}\n${T('已打开', 'open for')} ${Math.round(performance.now() / 1000)} s · ${T('全部图', 'pictures')} ${Object.entries(n).map(([k, v]) => `${k} ${v}`).join('，')}${hv ? `\n${T('背景视频', 'video')} ${hv.classList.contains('on') ? T('在放', 'playing') : T('没放', 'off')}${hv.error ? ' ' + hv.error.message : ''}` : ''}\n${T('屏幕里的图', 'on screen')}\n${now.join('\n') || '  -'}${errs.length ? `\n${T('报错', 'errors')} ${errs.slice(0, 3).join(' | ')}` : ''}${three()}`;
  };
  tick(); setInterval(tick, 1000);
}
