import * as THREE from './three/v3d.js';
import { OrbitControls } from './three/v3d.js';
import { envMap, precompile } from './env3d.js';
import { dragHint } from './hint3d.js';
import { load, light, loadLight, guard } from './guard3d.js';
const M = (color, metalness, roughness, x = {}) => ({ color, metalness, roughness, ...x });
const MAT = {
  white: M(0xf1f1ef, 0, 0.5), graphite: M(0x6b6f76, 0.35, 0.5), dark: M(0x33363b, 0.3, 0.5), print: M(0x4a4f57, 0, 0.7), print_l: M(0xe8e8e6, 0, 0.6), inlay: M(0x30343a, 0, 0.25), pipe: M(0xdfe5e8, 0, 0.3),
  mask: M(0x145c3c, 0, 0.42), silk: M(0xeeeeea, 0, 0.7), gold: M(0xe0b356, 0.85, 0.35), tin: M(0xc8cacd, 0.8, 0.38), steel: M(0xc6c9cd, 0.85, 0.3), chip: M(0x25272b, 0, 0.5), cap: M(0x9b7a56, 0, 0.55),
  nylon: M(0xe6e1d3, 0, 0.55), xt: M(0xe8a91c, 0, 0.5), ledg: M(0x7cc46a, 0, 0.4), ledy: M(0xe6b13c, 0, 0.4), pad: M(0x6f97bb, 0, 0.8),
};
const C = (x, y) => [[x, y], [x, -y], [-x, y], [-x, -y]];
const CFG = {
  dcu: {
    up: { top: 46, pipes: 28, pcb: 16, bottom: 0 }, box: [107, 85, 26], az: -46,
    ports: { ch1: [-40.5, 42.5, 13, 0, 1], ch2: [-16, 42.5, 13, 0, 1], ch3: [8.5, 42.5, 13, 0, 1], ch4: [33, 42.5, 13, 0, 1], power: [-53.5, -2, 14, -1, 0], brake: [-53.5, -22, 13, -1, 0], ein: [-13, -42.5, 16, 0, -1], imu: [10, -42.5, 11, 0, -1], eout: [34.4, -42.5, 16, 0, -1], usb: [53.5, -6.5, 11, 1, 0] },
    layers: { top: ['top', 17, C(51.2, 40.2)], pipes: ['pipes', 16, [[47, 24.5], [22.5, 24.5], [-1.5, 24.5], [-26, 24.5]]], pcb: ['pcb', 7, C(49, 38)], bottom: ['bottom', 4, C(51.2, 40.2)] },
  },
  switch: {
    up: { top: 33, pad: 23, pcb: 14, padb: 8, bottom: 0, screws: -10 }, box: [56.6, 31.1, 14.6], az: -46,
    ports: { ch2: [-18.2, -15.5, 9, 0, -1], ch3: [0.5, -15.5, 9, 0, -1], usb: [14.8, -15.5, 8.2, 0, -1], ch1: [-28.3, 4, 9, -1, 0], power: [28.3, 6.8, 9, 1, 0], debug: [28.3, -7, 9, 1, 0] },
    layers: { top: ['top', 10, C(28, 15.2)], pad: ['pad', 8, [[4.2, 7], [4.2, -1.6], [-4.4, 7], [-4.4, -1.6]]], pcb: ['pcb', 6, C(27.2, 14.2)], bottom: ['bottom', 3, C(28, 15.2)], screws: ['screws', 2, [[-15.9, -3.9], [10, 10.6]]] },
  },
};
const ease = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2), clamp = (x) => Math.max(0, Math.min(1, x));
export async function mount(host, { base, key, mode = 'shut', onMode, onStop, canvas: given } = {}) {
  const cfg = CFG[key], full = () => Promise.all([fetch(`${base}${key}.json`).then((r) => r.json()), load(`${base}${key}.bin`)]).then(([info, ab]) => ({ info, ab }));
  const data = light() ? loadLight(`${base}${key}-m.rz`).catch(full) : full(); data.catch(() => {});
  const stage = host.querySelector('[data-part3d]'), L = cfg.box[0], still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const canvas = given || document.createElement('canvas'); stage.prepend(canvas);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true }); renderer.debug.checkShaderErrors = false;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.08; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene(), bg = 0xd3d6d8; scene.background = new THREE.Color(bg); scene.fog = new THREE.Fog(bg, 7, 13);
  const env = envMap(renderer, base); env.catch(() => {}); scene.environmentIntensity = 0.55;
  const cam = new THREE.PerspectiveCamera(24, 16 / 9, 0.05, 40); cam.up.set(0, 0, 1);
  const sun = new THREE.DirectionalLight(0xfff6ec, 2.3); sun.position.set(1.6, -1.8, 3.4); sun.castShadow = true; sun.shadow.mapSize.setScalar(light() ? 1024 : 2048); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.006; sun.shadow.radius = 4;
  Object.assign(sun.shadow.camera, { left: -1.5, right: 1.5, top: 1.5, bottom: -1.5, near: 0.5, far: 8 });
  const rim = new THREE.DirectionalLight(0xeef2ff, 1.0); rim.position.set(-2.4, 1.6, 1.3);
  scene.add(sun, rim, new THREE.HemisphereLight(0xffffff, 0xa4a8ac, 1.0));
  const floor = new THREE.Mesh(new THREE.CircleGeometry(12, 64), new THREE.MeshStandardMaterial({ color: 0xb6babd, metalness: 0, roughness: 0.9 })); floor.receiveShadow = true; scene.add(floor);
  await precompile(renderer, scene, cam, env, Object.values(MAT).map((m) => new THREE.MeshStandardMaterial(m)));
  const { info, ab, meshes } = await data, root = new THREE.Group(), flip = new THREE.Group(), groups = {}, k = info.scale / L; root.add(flip); scene.add(root);
  const mid = cfg.box[2] / 2 / L; flip.position.z = mid;
  for (const [pi, p] of info.parts.entries()) {
    const g = new THREE.BufferGeometry(), lm = meshes && meshes[pi], q = lm || new Int16Array(ab, p.pos, p.nv * 4), n = lm || new Int8Array(ab, p.nrm, p.nv * 4), v3 = lm ? lm.pos.map((v) => v * 1000 / L) : new Float32Array(p.nv * 3), n3 = lm ? lm.nrm : new Float32Array(p.nv * 3);
    if (!lm) for (let i = 0; i < p.nv; i++) for (let j = 0; j < 3; j++) { v3[i * 3 + j] = q[i * 4 + j] * k; n3[i * 3 + j] = n[i * 4 + j] / 127; }
    g.setAttribute('position', new THREE.BufferAttribute(v3, 3)); g.setAttribute('normal', new THREE.BufferAttribute(n3, 3));
    g.setIndex(new THREE.BufferAttribute(lm ? lm.idx : new (p.u32 ? Uint32Array : Uint16Array)(ab, p.idx, p.ni), 1));
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial(MAT[p.mat])); m.castShadow = !/print|silk|gold/.test(p.mat); m.receiveShadow = true; m.position.z = -mid;
    if (!groups[p.group]) flip.add(groups[p.group] = new THREE.Group());
    groups[p.group].add(m);
  }
  // Measured bounds include connectors and fasteners beyond the nominal case.
  const layers = Object.entries(groups).map(([id, group]) => {
    let right = -Infinity, low = Infinity, high = -Infinity;
    for (const { geometry } of group.children) {
      geometry.computeBoundingBox();
      const { min, max } = geometry.boundingBox;
      right = Math.max(right, max.x);
      low = Math.min(low, min.z - mid); high = Math.max(high, max.z - mid);
    }
    return { group, up: (cfg.up[id] || 0) / L, right, low, high };
  });
  const NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg'); svg.setAttribute('class', 'p3-lines'); svg.setAttribute('aria-hidden', 'true'); canvas.after(svg);
  const labels = [...stage.querySelectorAll('[data-l]')].map((el) => {
    const [kind, id] = el.dataset.l.split(':'), line = document.createElementNS(NS, 'path'), dot = document.createElementNS(NS, 'circle'); dot.setAttribute('r', '2.5'); svg.append(line, dot);
    return { el, kind, id, line, dot, a: 0 };
  });
  const controls = new OrbitControls(cam, canvas);
  Object.assign(controls, { enableDamping: true, dampingFactor: 0.07, enablePan: false, maxPolarAngle: Math.PI * 0.49, minPolarAngle: 0.25, rotateSpeed: 0.7, zoomSpeed: 0.8 });
  canvas.style.touchAction = 'pan-y';
  const lows = Math.min(...Object.values(cfg.up)), tops = Math.max(...Object.values(cfg.up)), hOpen = (tops - lows + cfg.box[2]) / L, hShut = cfg.box[2] / L;
  let W = 1, H = 1, dist = { shut: 3, open: 3 }, fitted = false;
  const size = () => {
    if (!stage.clientWidth || !stage.clientHeight) return;
    const prev = dist;
    W = stage.clientWidth; H = stage.clientHeight; renderer.setSize(W, H, false); cam.aspect = W / H; cam.updateProjectionMatrix(); svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    const t = Math.tan(cam.fov * Math.PI / 360), narrow = W < 560; dist = { shut: Math.max(1.22 / (2 * t), 1.3 / (2 * t * cam.aspect * (narrow ? 0.88 : 0.7))), open: Math.max((hOpen + 0.62) / (2 * t * 0.86), 1.24 / (2 * t * cam.aspect * (narrow ? 0.62 : 0.6))) };
    if (fitted) {
      const scale = dist[st] / prev[st];
      cam.position.sub(controls.target).multiplyScalar(scale).add(controls.target);
      if (tr) tr.d0 *= scale;
    }
  };
  new ResizeObserver(size).observe(stage); size();
  controls.minDistance = 1.2; controls.maxDistance = 9;
  const dir0 = (el, az = cfg.az) => new THREE.Vector3(Math.cos(az * Math.PI / 180) * Math.cos(el), Math.sin(az * Math.PI / 180) * Math.cos(el), Math.sin(el));
  const zOf = (m) => (m === 'open' ? hOpen / 2 - 0.06 : hShut * 0.4);
  controls.target.set(0, 0, zOf(mode)); cam.position.copy(controls.target).addScaledVector(dir0(mode === 'open' ? 0.46 : 0.52), dist[mode]); controls.update();
  let st = mode, x = mode === 'open' ? 1 : 0, tr = null, seen = false, auto = !still, visible = true, inAt = 0; const v = new THREE.Vector3(), o = new THREE.Vector3(), nv = new THREE.Vector3();
  fitted = true;
  const pose = (u) => {
    const r = info.flip ? ease(clamp(u / 0.62)) : 0, e = info.flip ? ease(clamp((u - 0.3) / 0.7)) : ease(u);
    if (info.flip) flip.rotation.y = Math.PI * (1 - r);
    // The lowest corner after a Y rotation has max X and either min or max Z.
    const sin = Math.sin(flip.rotation.y), cos = Math.cos(flip.rotation.y);
    let support = 0;
    for (const { group, up, right, low, high } of layers) {
      group.position.z = e * up;
      support = Math.max(support, sin * right - cos * ((cos < 0 ? high : low) + group.position.z));
    }
    const rest = mid - e * lows / L;
    const hop = info.flip ? Math.sin(Math.PI * clamp(u / 0.62)) * 0.42 : 0;
    flip.position.z = Math.max(rest + hop, support + 0.0001);
    renderer.shadowMap.needsUpdate = true;
    return zOf('shut') + (zOf('open') - zOf('shut')) * e + flip.position.z - rest;
  };
  controls.target.z = pose(x);
  const hint = dragHint(stage, { canvas, cam, controls });
  const G = guard({ renderer, host, canvas, onStop: (w) => { hint.done(); host.classList.remove('has3d'); if (onStop) onStop(w); } });
  const set = (m) => {
    if (m === st || G.stopped) return;
    st = m; auto = false; const off = v.subVectors(cam.position, controls.target).length();
    tr = { t: performance.now(), x0: x, x1: m === 'open' ? 1 : 0, d0: off, ms: still ? 1 : info.flip ? 2300 : 1700 };
    if (onMode) onMode(m);
  };
  controls.addEventListener('start', () => { seen = true; });
  new IntersectionObserver((es) => { const e = es[es.length - 1]; visible = e.isIntersecting; if (e.intersectionRatio >= 0.55) { if (!inAt) inAt = performance.now(); } }, { threshold: [0, 0.55, 1] }).observe(stage);
  const place = (l, vis, ax, ay, bx, by, left) => {
    l.a += ((vis ? 1 : 0) - l.a) * 0.18; const s = l.a < 0.02 ? 0 : l.a; l.el.style.opacity = s; l.line.style.opacity = l.dot.style.opacity = s;
    if (!vis) return;
    l.el.style.transform = `translate(${bx.toFixed(1)}px, ${by.toFixed(1)}px) translate(${left ? '-100%' : l.kind === 'layer' ? '0' : '-50%'}, -50%)`;
    l.line.setAttribute('d', `M${ax.toFixed(1)} ${ay.toFixed(1)}L${bx.toFixed(1)} ${by.toFixed(1)}`); l.dot.setAttribute('cx', ax.toFixed(1)); l.dot.setAttribute('cy', ay.toFixed(1));
  };
  const px = (p) => { p.project(cam); return [(p.x + 1) * W / 2, (1 - p.y) * H / 2]; };
  const tag = () => {
    const rest = !tr, rows = [], used = [];
    const inside = (x, y) => x >= 3 && x <= W - 3 && y >= 3 && y <= H - 3;
    for (const l of labels) {
      if (l.kind === 'port') {
        const c = cfg.ports[l.id]; nv.set(c[3], c[4], 0).applyQuaternion(flip.quaternion); v.set(c[0] / L, c[1] / L, c[2] / L - mid).applyMatrix4(flip.matrixWorld);
        o.subVectors(cam.position, v).normalize(); const vis = st === 'shut' && rest && nv.dot(o) > 0.2; const [ax, ay] = px(o.copy(v)); let [bx, by] = px(o.copy(v).addScaledVector(nv, 0.15)); by += 8;
        if (vis && inside(ax, ay)) {
          const w = l.el.offsetWidth / 2 + 4, h = l.el.offsetHeight / 2 + 2;
          bx = Math.max(w + 2, Math.min(W - w - 2, bx));
          by = Math.max(h + 4, Math.min(H - h - 4, by));
          const y = [0, 1, -1, 2, -2, 3, -3].map(n => by + n * (h * 2 + 1)).find(y =>
            y >= h && y <= H - h && !used.some(u => Math.abs(u.x - bx) < u.w + w && Math.abs(u.y - y) < u.h + h));
          if (y !== undefined) { used.push({ x: bx, y, w, h }); place(l, true, ax, ay, bx, y, false); continue; }
        }
        place(l, false);
      } else {
        const c = cfg.layers[l.id], z = (c[1] / L) - mid + groups[c[0]].position.z; let b = null;
        for (const [x1, y1] of c[2]) { const q = px(v.set(x1 / L, y1 / L, z).applyMatrix4(flip.matrixWorld)); if (!b || q[0] > b[0]) b = q; }
        rows.push([l, b]);
      }
    }
    rows.sort((a, b) => a[1][1] - b[1][1]); let py = -99; const xr = Math.max(...rows.map((r) => r[1][0]), 0);
    rows.forEach(([l, b], i) => {
      const y = Math.max(20, py + 32, Math.min(b[1], H - 20 - 32 * (rows.length - 1 - i)));
      py = y;
      place(l, st === 'open' && rest && inside(...b), b[0], b[1], Math.min(xr + (W < 560 ? 14 : 44), W - l.el.offsetWidth - 8), y, false);
    });
  };
  const frame = (now) => {
    if (G.stopped) return;
    requestAnimationFrame(frame);
    if (!visible) { G.reset(); return; }
    G.frame(now); if (G.stopped) return;
    if (auto && inAt && now - inAt > 1500 && !seen) set('open');
    if (tr) {
      const u = clamp((now - tr.t) / tr.ms), e = ease(u); x = tr.x0 + (tr.x1 - tr.x0) * u;
      const z = pose(x), d = tr.d0 + (dist[st] - tr.d0) * e;
      const clearance = 3.65 * Math.sin(flip.rotation.y);
      v.subVectors(cam.position, controls.target).setLength(Math.max(d, clearance)); controls.target.z = z; cam.position.copy(controls.target).add(v);
      if (u >= 1) tr = null;
    }
    if (W < 560) cam.setViewOffset(W, H, W * 0.085 * x, 0, W, H); else if (cam.view) cam.clearViewOffset();
    hint.tick(now, !!tr); controls.update(); scene.updateMatrixWorld(); tag(); renderer.render(scene, cam);
  };
  await renderer.compileAsync(scene, cam);
  host.classList.add('has3d'); requestAnimationFrame(frame);
  return { set, resume() { G.resume(); host.classList.add('has3d'); requestAnimationFrame(frame); } };
}
