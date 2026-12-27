import * as THREE from './three/v3d.js';
import { OrbitControls } from './three/v3d.js';
import { envMap, precompile } from './env3d.js';
import { dragHint } from './hint3d.js';
import { load, light, loadLight, guard } from './guard3d.js';
const ORANGE = 0xf08a1c;
const MAT = {
  shell: { color: 0xc9d2dc, metalness: 0.2, roughness: 0.15, transparent: true, opacity: 0.16, depthWrite: false },
  back: { color: 0x6b737c, metalness: 0.8, roughness: 0.35 },
  pole_n: { color: 0xc0574a, metalness: 0.55, roughness: 0.4 },
  pole_s: { color: 0x4f78b0, metalness: 0.55, roughness: 0.4 },
  ndfeb: { color: 0xa9b0b8, metalness: 0.9, roughness: 0.25 },
  alnico: { color: 0xd9c27a, metalness: 0.6, roughness: 0.35, emissive: 0x000000 },
  coil: { color: 0xc27a3e, metalness: 0.85, roughness: 0.35, emissive: 0x000000 },
  spacer: { color: 0xcdb98e, metalness: 0, roughness: 0.7 },
  rubber: { color: 0x1d2024, metalness: 0, roughness: 0.9 },
  ankle: { color: 0x3a4048, metalness: 0.6, roughness: 0.45 },
};
export async function mount(host, { base, state = 'on', canvas: given } = {}) {
  const full = () => Promise.all([fetch(base + 'foot.json').then((r) => r.json()), load(base + 'foot.bin')]).then(([info, ab]) => ({ info, ab }));
  const data = light() ? loadLight(base + 'foot-m.rz').catch(full) : full(); data.catch(() => {});
  const stage = host.querySelector('[data-epm3d]');
  const canvas = given || document.createElement('canvas'); stage.appendChild(canvas);
  const mobile = matchMedia('(max-width: 760px)').matches;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true }); renderer.debug.checkShaderErrors = false;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = !mobile;
  const scene = new THREE.Scene();
  const env = envMap(renderer, base); env.catch(() => {}); scene.environmentIntensity = 0.7;
  const cam = new THREE.PerspectiveCamera(30, 4 / 3, 0.005, 3); cam.up.set(0, 0, 1);
  scene.add(new THREE.HemisphereLight(0xdfe6ef, 0x0a0c10, 0.6));
  const key = new THREE.DirectionalLight(0xffffff, 2.2); key.position.set(0.15, -0.25, 0.4); key.castShadow = !mobile; key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow.camera, { left: -0.15, right: 0.15, top: 0.15, bottom: -0.15, near: 0.05, far: 1 }); key.shadow.bias = -0.0005; scene.add(key);
  const plate = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.17, 0.012), new THREE.MeshStandardMaterial({ color: 0x59626c, metalness: 0.6, roughness: 0.45, transparent: true, opacity: 0.62, depthWrite: false }));
  plate.position.z = -0.006; plate.receiveShadow = true; scene.add(plate);
  const mats = Object.fromEntries(Object.entries(MAT).map(([k, v]) => [k, new THREE.MeshStandardMaterial({ ...v, side: k === 'shell' ? THREE.DoubleSide : THREE.FrontSide })]));
  await precompile(renderer, scene, cam, env, Object.values(mats));
  const { info, ab, meshes } = await data, foot = new THREE.Group(); scene.add(foot);
  const edgeM = new THREE.LineBasicMaterial({ color: 0xdfe8f2, transparent: true, opacity: 0.35 });
  for (const [pi, p] of info.parts.entries()) {
    const g = new THREE.BufferGeometry(), lm = meshes && meshes[pi]; let n3 = lm && lm.nrm;
    if (!lm) { const n8 = new Int8Array(ab, p.nrm, p.nv * 4); n3 = new Float32Array(p.nv * 3); for (let i = 0; i < p.nv; i++) for (let k = 0; k < 3; k++) n3[i * 3 + k] = n8[i * 4 + k] / 127; }
    g.setAttribute('position', new THREE.BufferAttribute(lm ? lm.pos : new Float32Array(ab, p.pos, p.nv * 3), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(n3, 3)); g.setIndex(new THREE.BufferAttribute(lm ? lm.idx : new Uint32Array(ab, p.idx, p.ni), 1));
    const m = new THREE.Mesh(g, mats[p.role]); m.castShadow = p.role !== 'shell'; m.receiveShadow = true; m.renderOrder = p.role === 'shell' ? 2 : 0;
    foot.add(m);
    if (p.role === 'shell') { const e = new THREE.LineSegments(new THREE.EdgesGeometry(g, 30), edgeM); e.renderOrder = 3; foot.add(e); }
  }
  const poles = info.parts.filter((p) => p.role === 'pole_n' || p.role === 'pole_s').map((p) => ({ x: p.c[0], n: p.role === 'pole_n' })).sort((a, b) => a.x - b.x);
  const pairs = []; for (let i = 0; i + 1 < poles.length; i++) pairs.push(poles[i].n ? [poles[i].x, poles[i + 1].x] : [poles[i + 1].x, poles[i].x]);
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const curves = { on: [], off: [] };
  for (const [xn, xs] of pairs) for (const y of [0]) {
    const d = xs - xn, m = (xn + xs) / 2;
    curves.on.push(new THREE.CatmullRomCurve3([V(xn, y, 0.006), V(xn + 0.12 * d, y, -0.004), V(m, y, -0.0098), V(xs - 0.12 * d, y, -0.004), V(xs, y, 0.006)]));
    curves.off.push(new THREE.CatmullRomCurve3([V(xn, y, 0.004), V(xn, y, 0.012), V(xn + 0.1 * d, y, 0.0205), V(m, y, 0.0215), V(xs - 0.1 * d, y, 0.0205), V(xs, y, 0.012), V(xs, y, 0.004)]));
  }
  const fluxMat = { on: new THREE.MeshBasicMaterial({ color: new THREE.Color(ORANGE).multiplyScalar(1.6), transparent: true, opacity: 0, toneMapped: false, depthTest: false }),
    off: new THREE.MeshBasicMaterial({ color: new THREE.Color(0x8fb8ff).multiplyScalar(1.3), transparent: true, opacity: 0, toneMapped: false, depthTest: false }) };
  const flux = { on: new THREE.Group(), off: new THREE.Group() };
  const beads = {};
  for (const k of ['on', 'off']) {
    for (const c of curves[k]) { const t = new THREE.Mesh(new THREE.TubeGeometry(c, 40, 0.0006, 8, false), fluxMat[k]); t.renderOrder = 5; flux[k].add(t); }
    const nb = curves[k].length * 4;
    beads[k] = new THREE.InstancedMesh(new THREE.SphereGeometry(0.0014, 12, 8), fluxMat[k], nb); beads[k].renderOrder = 6; flux[k].add(beads[k]);
    (k === 'on' ? scene : foot).add(flux[k]);
  }
  const controls = new OrbitControls(cam, canvas);
  const home = () => { cam.position.set(0.13, -0.17, 0.054 + lift / 2); controls.target.set(0, 0, 0.019 + lift / 2); controls.update(); };
  let st = state, lift = st === 'on' ? 0 : 0.012, pulse = 0, mix = st === 'on' ? 1 : 0, visible = true, last = performance.now();
  Object.assign(controls, { enableDamping: true, dampingFactor: 0.08, enablePan: false, minDistance: 0.09, maxDistance: 0.45, maxPolarAngle: Math.PI * 0.5, rotateSpeed: 0.7, autoRotate: true, autoRotateSpeed: 0.6 });
  home(); canvas.addEventListener('dblclick', home);
  controls.addEventListener('start', () => { controls.autoRotate = false; });
  canvas.style.touchAction = 'pan-y';
  const size = () => { const w = stage.clientWidth, h = stage.clientHeight; if (!w || !h) return; renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); };
  new ResizeObserver(size).observe(stage); size();
  new IntersectionObserver((es) => es.forEach((e) => { visible = e.isIntersecting; })).observe(host);
  const M4 = new THREE.Matrix4();
  const hint = dragHint(stage, { canvas, cam, controls });
  const G = guard({ renderer, host, canvas, onStop: () => { hint.done(); host.classList.remove('has3d'); } });
  const frame = (now) => {
    if (G.stopped) return;
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (!visible) { G.reset(); return; }
    G.frame(now); if (G.stopped) return;
    const want = st === 'on' ? 1 : 0;
    mix += (want - mix) * Math.min(1, dt * 5);
    const dy = ((st === 'on' ? 0 : 0.012) - lift) * Math.min(1, dt * 4);
    lift += dy; cam.position.z += dy / 2; controls.target.z += dy / 2;
    foot.position.z = lift;
    pulse = Math.max(0, pulse - dt * 2.2);
    const glow = new THREE.Color(ORANGE).multiplyScalar(2.5 * pulse);
    mats.coil.emissive.copy(glow); mats.alnico.emissive.copy(glow).multiplyScalar(0.5);
    fluxMat.on.opacity = 0.95 * mix; fluxMat.off.opacity = 0.9 * (1 - mix);
    for (const k of ['on', 'off']) {
      const cs = curves[k], n = 4, ph = (now / 1000) * 0.35;
      cs.forEach((c, i) => { for (let j = 0; j < n; j++) { const u = (j / n + ph) % 1; M4.makeTranslation(c.getPointAt(u)); beads[k].setMatrixAt(i * n + j, M4); } });
      beads[k].instanceMatrix.needsUpdate = true;
    }
    hint.tick(now); controls.update(); renderer.render(scene, cam);
  };
  await renderer.compileAsync(scene, cam);
  host.classList.add('has3d'); requestAnimationFrame(frame);
  return { set(s) { if (s !== st) { st = s; pulse = 1; } } };
}
