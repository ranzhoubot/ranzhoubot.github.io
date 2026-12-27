import * as THREE from './three/v3d.js';
const SWING = 3.6, WAIT = 0.6, ANGLE = 0.2, HAND = 7;
export function dragHint(root, { canvas, cam, controls }) {
  const el = root.querySelector('[data-drag3d]'), hand = el && el.querySelector('[data-hand]');
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const Z = new THREE.Vector3(0, 0, 1), d = new THREE.Vector3();
  let gone = !el, inView = false, x0 = null, clock = 0, last = 0, ang = 0;
  const done = () => { gone = true; root.classList.remove('drag-on'); };
  // Keep the middle of the scene and the bottom playback controls clear.
  if (el && root.matches('[data-stage], [data-part3d]')) {
    const icon = el.querySelector('svg');
    const position = () => {
      const chip = root.querySelector('.chip:not([hidden])');
      const compact = matchMedia('(max-width: 760px)').matches;
      el.style.cssText = compact ? 'left:auto;right:10px;top:12px;bottom:auto;transform:none;font-size:11px;padding:4px 9px;gap:4px' : '';
      if (icon) {
        icon.style.cssText = compact ? 'width:30px;height:16px' : '';
        if (compact && chip && el.offsetWidth + chip.offsetWidth + 28 > root.clientWidth) {
          el.style.fontSize = '0'; el.style.gap = '0';
          icon.style.width = '40px';
        }
      }
    };
    const observer = new ResizeObserver(position);
    observer.observe(root); root.querySelectorAll('.chip').forEach(el => observer.observe(el)); position();
  }
  controls.enableZoom = false;
  root.addEventListener('pointerdown', (e) => { if (e.target !== canvas) return; controls.enableZoom = true; if (e.isPrimary) x0 = e.clientX; }, true);
  addEventListener('pointermove', (e) => { if (x0 !== null && e.isPrimary && Math.abs(e.clientX - x0) > 12) done(); });
  for (const n of ['pointerup', 'pointercancel']) addEventListener(n, (e) => { if (e.isPrimary) x0 = null; });
  canvas.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse' && !e.buttons) controls.enableZoom = false; });
  new IntersectionObserver((es) => { inView = es[es.length - 1].intersectionRatio >= 0.55; }, { threshold: [0, 0.55, 1] }).observe(root);
  const tick = (now, busy = false) => {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (gone) return;
    if (inView) root.classList.add('drag-on');
    if (busy || x0 !== null || !inView) return;
    clock += dt;
    const u = (clock - WAIT) / SWING;
    const on = !still && u > 0 && u < 1, edge = Math.min(1, u * 6, (1 - u) * 6);
    const s = on ? Math.sin(u * Math.PI * 4) * edge * edge * (3 - 2 * edge) : 0, a = -ANGLE * s;
    if (a !== ang) { d.subVectors(cam.position, controls.target).applyAxisAngle(Z, a - ang); cam.position.copy(controls.target).add(d); ang = a; }
    if (hand) hand.setAttribute('transform', `translate(${(HAND * s).toFixed(2)} 0)`);
    if (u >= 1) done();
  };
  return { tick, done };
}
