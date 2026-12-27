import * as THREE from './three/v3d.js';
import { OrbitControls } from './three/v3d.js';
import { envMap, precompile } from './env3d.js';
import { Robot, geosFrom, geosLight, mats } from './demo3d.js';
import { dragHint } from './hint3d.js';
import { load, light, loadLight, guard } from './guard3d.js';
const ease = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
export async function mount(host, { base, canvas: given } = {}) {
  // The mobile mesh embeds an earlier folded pose. Both mesh variants
  // must use the same checked arm pose as the manhole playback.
  const pose = host.dataset.stow ? JSON.parse(host.dataset.stow)
    : (await fetch(base + 'clip.json').then(r => r.json())).arm_poses.manhole;
  const full = () => Promise.all([fetch(base + 'robot.json').then(r => r.json()), load(base + 'robot.bin')])
    .then(([rInfo, ab]) => ({ rInfo, geos: () => geosFrom(rInfo, ab) }));
  const data = light() ? loadLight(base + 'robot-m.rz').then(r => ({ rInfo: r.info, geos: () => geosLight(r) })).catch(full) : full(); data.catch(() => {});
  const stage = host.querySelector('[data-anat3d]');
  const canvas = given || document.createElement('canvas'); stage.appendChild(canvas);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true }); renderer.debug.checkShaderErrors = false;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.1;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0xd3d6d8); scene.fog = new THREE.Fog(0xd3d6d8, 3.6, 7.5);
  const env = envMap(renderer, base); env.catch(() => {}); scene.environmentIntensity = 0.6;
  const cam = new THREE.PerspectiveCamera(30, 16 / 10, 0.02, 30); cam.up.set(0, 0, 1);
  const key = new THREE.DirectionalLight(0xfff3e6, 2.6); key.position.set(2.2, 1.6, 3.2); key.castShadow = true;
  key.shadow.mapSize.setScalar(light() ? 1024 : 2048); Object.assign(key.shadow.camera, { left: -1.4, right: 1.4, top: 1.4, bottom: -1.4, near: 0.5, far: 8 }); key.shadow.bias = -0.0003; key.shadow.normalBias = 0.01; key.shadow.radius = 4;
  const rimL = new THREE.DirectionalLight(0xf0f3ff, 1.1); rimL.position.set(-2.5, 2.2, 1.4);
  const rimR = new THREE.DirectionalLight(0xf0f3ff, 0.9); rimR.position.set(-1.8, -2.6, 1.6);
  scene.add(key, rimL, rimR, new THREE.HemisphereLight(0xffffff, 0x9a9ea2, 1.1));
  const floor = new THREE.Mesh(new THREE.CircleGeometry(6, 64), new THREE.MeshStandardMaterial({ color: 0xb4b8bb, metalness: 0, roughness: 0.85 }));
  floor.receiveShadow = true; scene.add(floor);
  const M = mats(light()); await precompile(renderer, scene, cam, env, [M.alu, M.carbon]);
  const { rInfo, geos } = await data, robot = new Robot(rInfo, geos(), M); scene.add(robot.root);
  robot.update({ p: [0, 0, 0.4429], q: [1, 0, 0, 0], legs: [0, 1, 2, 3].map(() => [0, 0, 0, 0, 0]), arm: pose, epm: 0 }, 0);
  robot.root.updateMatrixWorld(true);
  const W = (g, v = [0, 0, 0]) => new THREE.Vector3(...v).applyMatrix4(g.matrix);
  const parts = [
    // Aim between the tool tip and shoulder so the nozzle stays in frame.
    { a: W(robot.armL[3]), aim: W(robot.base, [0.15, -0.03, 0.27]), dir: [0.27, 1, 0.34], d: 1.38 },
    { a: W(robot.base, [0, 0.1, -0.025]), dir: [0.05, 1, 0.24], d: 1.05 },
    { a: W(robot.links.RL_shank), dir: [-0.35, 0.9, 0.3], d: 0.75 },
    { a: W(robot.links.FL_foot, [0, 0, 0.0]), dir: [0.85, 0.5, 0.22], d: 0.62 },
    { a: W(robot.base, [0.255, 0, -0.03]), dir: [1, -0.3, 0.25], d: 0.7 },
    { a: W(robot.links.FR_thigh, [0.25, 0, 0]), dir: [-0.35, -1, 0.45], d: 0.95 },
  ].map((p) => ({ ...p, pos: (p.aim || p.a).clone().add(new THREE.Vector3(...p.dir).normalize().multiplyScalar(p.d)) }));
  const home = { pos: new THREE.Vector3(1.95, 1.45, 1.08), tgt: new THREE.Vector3(0, 0.02, 0.32) };
  const mark = new THREE.Group();
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.036, 0.041, 48), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xff6a1a), transparent: true, opacity: 0, depthTest: false, toneMapped: false }));
  ring.renderOrder = 10; mark.add(ring); scene.add(mark);
  const controls = new OrbitControls(cam, canvas);
  Object.assign(controls, { enableDamping: true, dampingFactor: 0.07, enablePan: false, minDistance: 0.45, maxDistance: 5, maxPolarAngle: Math.PI * 0.495, rotateSpeed: 0.7, zoomSpeed: 0.8, autoRotate: true, autoRotateSpeed: 0.55 });
  cam.position.copy(home.pos); controls.target.copy(home.tgt); controls.update();
  canvas.style.touchAction = 'pan-y';
  let fly = null, sel = -1, fit = 1;
  // The canvas starts out display:none until compilation completes.
  const size = () => {
    const w = stage.clientWidth, h = stage.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix();
    const arm = parts[0], distance = Math.max(arm.d, 2.10 / cam.aspect);
    const prev = arm.pos.distanceTo(arm.aim);
    arm.pos.sub(arm.aim).setLength(distance).add(arm.aim);
    if (sel === 0) {
      if (fly) fly.b.d = distance;
      else cam.position.sub(controls.target).multiplyScalar(distance / prev).add(controls.target);
    }
    const next = Math.max(1.07, 1.36 / cam.aspect);
    if (sel < 0 && !fly) cam.position.sub(controls.target).multiplyScalar(next / fit).add(controls.target);
    home.pos.sub(home.tgt).multiplyScalar(next / fit).add(home.tgt); fit = next;
  };
  new ResizeObserver(size).observe(stage); size();
  const orbit = (p, t) => {
    const v = p.clone().sub(t);
    return { az: Math.atan2(v.y, v.x), el: Math.atan2(v.z, Math.hypot(v.x, v.y)), d: v.length() };
  };
  const flyTo = (pos, tgt, dur = 1.5) => {
    const a = orbit(cam.position, controls.target), b = orbit(pos, tgt), delta = b.az - a.az;
    fly = { a, b, turn: Math.atan2(Math.sin(delta), Math.cos(delta)), t0: controls.target.clone(), t1: tgt.clone(), s: performance.now(), d: dur * 1000 };
    controls.autoRotate = false; controls.enabled = false;
  };
  const hint = dragHint(stage.parentElement, { canvas, cam, controls });
  const at = [...host.querySelectorAll('.spot')].map((el) => [el, el.getAttribute('style')]);
  const G = guard({ renderer, host, canvas, onStop: () => { hint.done(); host.classList.remove('has3d'); at.forEach(([el, st]) => el.setAttribute('style', st)); } });
  const select = (i) => {
    if (G.stopped) return;
    sel = i; hint.done();
    if (i < 0) { flyTo(home.pos, home.tgt, 1.6); return; }
    flyTo(parts[i].pos, parts[i].aim || parts[i].a, 1.5);
  };
  canvas.addEventListener('dblclick', () => select(-1));
  controls.addEventListener('start', () => { controls.autoRotate = false; });
  const spots = [...host.querySelectorAll('.spot')], v = new THREE.Vector3();
  spots.forEach((el) => {
    let x0 = null; el.style.touchAction = 'pan-y';
    el.addEventListener('pointerdown', (e) => { x0 = e.clientX; });
    el.addEventListener('pointermove', (e) => { if (x0 === null || !e.buttons || Math.abs(e.clientX - x0) < 8) return; x0 = null; canvas.dispatchEvent(new PointerEvent('pointerdown', e)); });
    for (const n of ['pointerup', 'pointercancel']) el.addEventListener(n, () => { x0 = null; });
  });
  let visible = true; const t00 = performance.now();
  new IntersectionObserver((es) => es.forEach((e) => { visible = e.isIntersecting; })).observe(host);
  const frame = (now) => {
    if (G.stopped) return;
    requestAnimationFrame(frame);
    if (!visible) { G.reset(); return; }
    G.frame(now); if (G.stopped) return;
    if (fly) {
      // Arc around the assembly instead of flying through it on opposite picks.
      const x = Math.max(0, Math.min(1, (now - fly.s) / fly.d)), e = ease(x);
      const { a, b, turn } = fly, arc = Math.sin(Math.PI * e);
      const az = a.az + turn * e, el = a.el + (b.el - a.el) * e + 0.26 * arc;
      const d = a.d + (b.d - a.d) * e + arc * Math.min(0.95, Math.abs(turn) * 0.48);
      controls.target.lerpVectors(fly.t0, fly.t1, e);
      cam.position.set(Math.cos(az) * Math.cos(el), Math.sin(az) * Math.cos(el), Math.sin(el)).multiplyScalar(d).add(controls.target);
      if (x >= 1) { fly = null; controls.enabled = true; if (sel < 0) controls.autoRotate = true; }
    }
    if (controls.autoRotate) controls.autoRotateSpeed = 0.55 * Math.cos((now - t00) / 4500);
    hint.tick(now, !!fly); controls.update();
    const on = sel >= 0 && !fly;
    ring.material.opacity += ((on ? 0.95 : 0) - ring.material.opacity) * 0.12;
    if (sel >= 0) { mark.position.copy(parts[sel].a); mark.quaternion.copy(cam.quaternion); const s = 1 + 0.08 * Math.sin(now / 260); mark.scale.setScalar(s * (cam.position.distanceTo(parts[sel].a) / 0.6)); }
    const placed = [], w = stage.clientWidth, h = stage.clientHeight, pad = (spots[0]?.offsetWidth || 34) * 0.56;
    const order = spots.map((_, i) => i);
    if (sel >= 0) order.unshift(...order.splice(sel, 1));
    for (const i of order) {
      const el = spots[i];
      v.copy(parts[i].a).project(cam);
      const x = (v.x + 1) * w / 2, y = (1 - v.y) * h / 2;
      const hide = Math.abs(v.z) > 1 || x < pad || x > w - pad || y < pad || y > h - pad ||
        placed.some(p => Math.hypot(p.x - x, p.y - y) < 2 * pad);
      el.style.visibility = hide ? 'hidden' : '';
      if (hide) continue;
      placed.push({ x, y });
      el.style.left = `${x}px`; el.style.top = `${y}px`; el.style.opacity = sel >= 0 && sel !== i ? '0.35' : '1';
    }
    renderer.render(scene, cam);
  };
  await renderer.compileAsync(scene, cam);
  host.classList.add('has3d'); requestAnimationFrame(frame);
  return { select };
}
