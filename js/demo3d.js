import * as THREE from './three/v3d.js';
import { OrbitControls } from './three/v3d.js';
import { envMap, precompile } from './env3d.js';
import { dragHint } from './hint3d.js';
import { load, light, loadLight, plain, guard } from './guard3d.js';
const LEGS = ['FL', 'FR', 'RL', 'RR'];
const CHAIN = ['hip', 'thigh', 'shank', 'cross', 'foot'];
const SPEED = 6;
const SHOW_HOSE = false;
const START = 15;
const ORANGE = 0xff6a1a;
function geosFrom(info, ab) {
  const g = {};
  for (const [k, it] of Object.entries(info.bin)) {
    const b = new THREE.BufferGeometry();
    b.setAttribute('position', new THREE.BufferAttribute(new Float32Array(ab, it.pos, it.nv * 3), 3));
    b.setAttribute('normal', new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(new Int8Array(ab, it.nrm, it.nv * 4), 4), 3, 0, true));
    b.setIndex(new THREE.BufferAttribute(it.u32 ? new Uint32Array(ab, it.idx, it.ni) : new Uint16Array(ab, it.idx, it.ni), 1));
    b.computeBoundingSphere(); g[k] = b;
  }
  return g;
}
function geosLight(d) {
  return Object.fromEntries(d.meshes.map((m, i) => { const b = new THREE.BufferGeometry(); b.setAttribute('position', new THREE.BufferAttribute(m.pos, 3)); b.setAttribute('normal', new THREE.BufferAttribute(m.nrm, 3)); b.setIndex(new THREE.BufferAttribute(m.idx, 1)); return [d.info.meshes[i].key, b]; }));
}
function mats(lite) {
  const S = (o) => new THREE.MeshStandardMaterial(o), P = ({ clearcoat, clearcoatRoughness, ...o }) => (lite ? S({ ...o, roughness: o.roughness * (1 - 0.25 * clearcoat) }) : new THREE.MeshPhysicalMaterial({ ...o, clearcoat, ...(clearcoatRoughness ? { clearcoatRoughness } : {}) }));
  return {
    alu: S({ color: 0x23262b, metalness: 0.7, roughness: 0.42 }),
    carbon: P({ color: 0x101215, metalness: 0.2, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.15 }),
    motor: S({ color: 0x1b1e23, metalness: 0.75, roughness: 0.38 }),
    lidar: P({ color: 0x0c0e12, metalness: 0.3, roughness: 0.3, clearcoat: 1 }),
    steel: S({ color: 0x9aa3ad, metalness: 0.9, roughness: 0.32 }),
    spring: S({ color: 0x858c94, metalness: 0.9, roughness: 0.44 }),
    rubber: S({ color: 0x131518, metalness: 0, roughness: 0.9 }),
    ankle: S({ color: 0x3b4048, metalness: 0.75, roughness: 0.35 }),
    print_light: S({ color: 0x5e636b, metalness: 0.1, roughness: 0.7 }),
    print_dark: S({ color: 0x24272c, metalness: 0.1, roughness: 0.75 }),
    glow: S({ color: 0xff7a2a, emissive: 0xff6a1a, emissiveIntensity: 2.4, roughness: 0.5 }),
    arm_light: P({ color: 0xd3d7dc, metalness: 0.05, roughness: 0.5, clearcoat: 0.3, clearcoatRoughness: 0.4 }),
    arm_dark: S({ color: 0x2a2e35, metalness: 0.5, roughness: 0.45 }),
    copper: S({ color: 0xc98a4b, metalness: 1, roughness: 0.3 }),
  };
}
function rims({ outline, holes, t }, m) {
  const pts = [], cos = Math.cos(25 * Math.PI / 180);
  for (const ring of [outline, ...holes]) {
    const r = ring.filter(([x, y], i) => { const [a, b] = ring[(i + 1) % ring.length]; return Math.hypot(a - x, b - y) > 1e-6; }), n = r.length;
    for (let i = 0; i < n; i++) {
      const [ax, ay] = r[(i + n - 1) % n], [x, y] = r[i], [bx, by] = r[(i + 1) % n], ux = x - ax, uy = y - ay, vx = bx - x, vy = by - y;
      pts.push(x, y, 0, bx, by, 0, x, y, t, bx, by, t);
      if ((ux * vx + uy * vy) / (Math.hypot(ux, uy) * Math.hypot(vx, vy)) <= cos) pts.push(x, y, 0, x, y, t);
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); return g.applyMatrix4(m);
}
function buildHull(h) {
  const g = new THREE.Group(), faders = [];
  const C = { floor: 0xa9aeb3, tbar: 0x9aa1a8, wall: 0xb3b8bc, end: 0xb3b8bc, flange: 0x9aa1a8, stiff: 0xa2a8ae, collar: 0x959ca3 };
  const edgeMat = new THREE.LineBasicMaterial({ color: 0x4d555d, transparent: true, opacity: 0.5 });
  for (const p of h.plates) {
    const sh = new THREE.Shape(p.outline.map(([a, b]) => new THREE.Vector2(a, b)));
    for (const ho of p.holes) sh.holes.push(new THREE.Path(ho.map(([a, b]) => new THREE.Vector2(a, b))));
    const geo = new THREE.ExtrudeGeometry(sh, { depth: p.t, bevelEnabled: false, curveSegments: 1 });
    const m = new THREE.Matrix4().makeBasis(new THREE.Vector3(...p.u), new THREE.Vector3(...p.v), new THREE.Vector3(...p.n)).setPosition(...p.o);
    geo.applyMatrix4(m);
    const mat = new THREE.MeshStandardMaterial({ color: C[p.kind] || 0x555b63, metalness: 0, roughness: 0.82, transparent: true });
    const mesh = new THREE.Mesh(geo, mat); mesh.castShadow = true; mesh.receiveShadow = true; g.add(mesh);
    const em = edgeMat.clone(); const edges = new THREE.LineSegments(rims(p, m), em); g.add(edges);
    if (p.kind !== 'floor' && p.kind !== 'tbar') {
      geo.computeBoundingBox(); const c = geo.boundingBox.getCenter(new THREE.Vector3());
      faders.push({ c, n: new THREE.Vector3(...p.n), mat, em, a: 1 });
    }
  }
  g.userData.faders = faders;
  const dark = new THREE.MeshStandardMaterial({ color: 0x2a2e34, metalness: 0.6, roughness: 0.4 });
  const rod = (a, b, r) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), 16), dark);
    m.position.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize()); m.castShadow = true; return m; };
  if (h.roller) g.add(rod(h.roller.a, h.roller.b, h.roller.r));
  if (h.boom) {
    const [x, y, z0, z1] = h.boom.post; g.add(rod([x, y, z0], [x, y, z1], 0.02));
    const [a, b] = h.boom.arm; g.add(rod(a, b, 0.014));
    const pulley = new THREE.Mesh(new THREE.TorusGeometry(0.035, 0.01, 8, 24), dark); pulley.position.set(...b); pulley.rotation.y = Math.PI / 2; g.add(pulley);
  }
  return g;
}
class Robot {
  constructor(info, geos, M) {
    this.root = new THREE.Group();
    const mk = () => { const g = new THREE.Group(); g.matrixAutoUpdate = false; this.root.add(g); return g; };
    const arr2mat = (a) => new THREE.Matrix4().set(a[0][0], a[0][1], a[0][2], a[0][3], a[1][0], a[1][1], a[1][2], a[1][3], a[2][0], a[2][1], a[2][2], a[2][3], 0, 0, 0, 1);
    this.legJ = {};
    for (const L of LEGS) this.legJ[L] = info.legs[L].joints.map((j) => ({ p: new THREE.Vector3(...j.p), a: new THREE.Vector3(...j.a).normalize(), rel: arr2mat(j.rel) }));
    this.base = mk(); this.links = {};
    for (const L of LEGS) for (const c of CHAIN) this.links[`${L}_${c}`] = mk();
    this.armL = []; for (let k = 0; k <= 6; k++) this.armL.push(mk());
    const rpy = (xyz, r) => new THREE.Matrix4().makeRotationZ(r[2]).multiply(new THREE.Matrix4().makeRotationY(r[1])).multiply(new THREE.Matrix4().makeRotationX(r[0])).setPosition(...xyz);
    this.armO = info.arm.joints.map((j) => rpy(j.xyz, j.rpy));
    const mt = info.arm_mount; this.mount = new THREE.Matrix4().makeRotationZ(mt.yaw_deg * Math.PI / 180).setPosition(...mt.pos);
    this.toolM = info.arm.tool_T ? new THREE.Matrix4().fromArray(info.arm.tool_T).transpose() : new THREE.Matrix4().makeTranslation(0, 0, info.arm.tcp);
    const add = (grp, geo, m) => { const x = new THREE.Mesh(geo, M[m] || M.alu); x.castShadow = true; x.receiveShadow = true; grp.add(x); };
    for (const m of info.meshes) {
      const geo = geos[m.key];
      if (m.link === 'base') add(this.base, geo, m.mat);
      else if (m.link.startsWith('arm')) add(this.armL[+m.link.slice(3)], geo, m.mat);
      else { const [typ, part] = m.link.split('_'); for (const L of LEGS) if (`leg${info.legs[L].type}` === typ) add(this.links[`${L}_${part}`], geo, m.mat); }
    }
    const tcp = new THREE.Vector3().setFromMatrixPosition(this.toolM);
    if (!info.arm.tool_meshes) {
    const path = new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0, 0.02), new THREE.Vector3(0, 0, tcp.z - 0.13), new THREE.Vector3(tcp.x * 0.35, 0, tcp.z - 0.06), tcp.clone().multiplyScalar(0.985)]);
    const torch = new THREE.Mesh(new THREE.TubeGeometry(path, 24, 0.016, 10), new THREE.MeshStandardMaterial({ color: 0x24282e, metalness: 0.55, roughness: 0.4 }));
    torch.castShadow = true; this.armL[6].add(torch);
    const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.016, 0.03, 16), new THREE.MeshStandardMaterial({ color: 0xc99a4c, metalness: 1, roughness: 0.3 }));
    nozzle.position.copy(tcp).lerp(path.points[2], 0.12); nozzle.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tcp.clone().sub(path.points[2]).normalize()); this.armL[6].add(nozzle);
    }
    this.rings = LEGS.map((L) => {
      const r = new THREE.Mesh(new THREE.RingGeometry(0.06, 0.075, 40), new THREE.MeshBasicMaterial({ color: new THREE.Color(ORANGE).multiplyScalar(2), transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
      r.position.set(info.sole_local[0], info.sole_local[1], info.sole_local[2] + 0.003); this.links[`${L}_foot`].add(r); return r;
    });
    this.gland = new THREE.Vector3(...info.tether_gland.pos);
    this.Tb = new THREE.Matrix4(); this.T6 = new THREE.Matrix4(); this.Ttool = new THREE.Matrix4();
    this._r = new THREE.Matrix4(); this._v = new THREE.Vector3(); this._q = new THREE.Quaternion(); this._one = new THREE.Vector3(1, 1, 1);
  }
  update(st, now) {
    const { _r, _v, _q } = this;
    _q.set(st.q[1], st.q[2], st.q[3], st.q[0]);
    this.Tb.compose(_v.set(st.p[0], st.p[1], st.p[2]), _q, this._one);
    this.base.matrix.copy(this.Tb); this.base.matrixWorldNeedsUpdate = true;
    LEGS.forEach((L, li) => {
      const T = this.Tb.clone(), q = st.legs[li];
      this.legJ[L].forEach((j, k) => {
        _r.makeRotationAxis(j.a, q[k]); _v.copy(j.p).applyMatrix4(_r).negate().add(j.p); _r.setPosition(_v);
        T.multiply(_r).multiply(j.rel);
        const g = this.links[`${L}_${CHAIN[k]}`]; g.matrix.copy(T); g.matrixWorldNeedsUpdate = true;
      });
      const on = (st.epm >> li) & 1, r = this.rings[li];
      r.material.opacity += ((on ? 0.9 : 0) - r.material.opacity) * 0.2;
      const s = on ? 1 + 0.06 * Math.sin(now * 5 + li) : 1; r.scale.set(s, s, 1);
    });
    const T = this.Tb.clone().multiply(this.mount);
    this.armL[0].matrix.copy(T); this.armL[0].matrixWorldNeedsUpdate = true;
    for (let k = 0; k < 6; k++) { T.multiply(this.armO[k]).multiply(_r.makeRotationZ(st.arm[k])); this.armL[k + 1].matrix.copy(T); this.armL[k + 1].matrixWorldNeedsUpdate = true; }
    this.T6.copy(T); this.Ttool.copy(T).multiply(this.toolM);
  }
  tcp() { return new THREE.Vector3().setFromMatrixPosition(this.Ttool); }
  axis() { return new THREE.Vector3().setFromMatrixColumn(this.Ttool, 2); }
  glandWorld() { return this.gland.clone().applyMatrix4(this.Tb); }
}
class Clip {
  constructor(info, ab) {
    this.info = info; this.cols = info.cols; this.nc = info.cols.length; this.n = info.n;
    const own = ab instanceof Float32Array;
    this.F = own ? ab : new Float32Array(ab, 0, this.n * this.nc);
    this.TS = own ? new Int16Array(0) : new Int16Array(ab, info.frames_bytes, info.tether_snaps * info.tether_nodes * 3);
    this.C = Object.fromEntries(info.cols.map((c, i) => [c, i]));
    this.T = new Float64Array(this.n); for (let i = 0; i < this.n; i++) this.T[i] = this.F[i * this.nc];
    this.dur = info.duration;
    this.steps = info.steps || [];
    this.tid = new Int32Array(this.n); let last = 0;
    for (let i = 0; i < this.n; i++) { const k = this.F[i * this.nc + this.C.tether]; if (k >= 0) last = k | 0; this.tid[i] = last; }
  }
  idx(t) { const T = this.T; let lo = 0, hi = this.n - 1; if (t <= T[0]) return 0; if (t >= T[hi]) return hi; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (T[m] <= t) lo = m; else hi = m; } return lo; }
  sample(t) {
    const i = this.idx(t), j = Math.min(i + 1, this.n - 1), F = this.F, nc = this.nc, C = this.C;
    const a = this.T[j] > this.T[i] ? Math.min(1, Math.max(0, (t - this.T[i]) / (this.T[j] - this.T[i]))) : 0;
    const v = (c) => F[i * nc + C[c]] * (1 - a) + F[j * nc + C[c]] * a, d = (c) => F[i * nc + C[c]];
    const sg = Math.sign(['qw', 'qx', 'qy', 'qz'].reduce((s, c) => s + F[i * nc + C[c]] * F[j * nc + C[c]], 0)) || 1;
    let q = ['qw', 'qx', 'qy', 'qz'].map((c) => F[i * nc + C[c]] * (1 - a) + F[j * nc + C[c]] * a * sg); const qn = Math.hypot(...q); q = q.map((x) => x / qn);
    const ang = (c) => { const x = F[i * nc + C[c]], y = F[j * nc + C[c]]; return x + Math.atan2(Math.sin(y - x), Math.cos(y - x)) * a; };
    return {
      t, p: [v('bx'), v('by'), v('bz')], q,
      legs: LEGS.map((L) => [0, 1, 2, 3, 4].map((k) => ang(`${L}${k}`))), arm: [0, 1, 2, 3, 4, 5].map((k) => ang(`a${k}`)),
      arc: d('arc') > 0.5, epm: d('epm') | 0, phase: this.info.phase_names[d('phase') | 0], tet: [this.tid[i], this.tid[j], a],
      step: (this.steps.find((s) => t >= s[0] && t < s[1]) || [0, 0, -1])[2],
    };
  }
  tether([i, j, a]) {
    const n = this.info.tether_nodes * 3, S = this.TS, out = [];
    for (let k = 0; k < n; k += 3) {
      const v = new THREE.Vector3(...[0, 1, 2].map((m) => (S[i * n + k + m] * (1 - a) + S[j * n + k + m] * a) / 1000));
      if (!out.length || v.distanceTo(out[out.length - 1]) > 0.002) out.push(v);
    }
    return out;
  }
}
function glowTex(inner, outer) {
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d');
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, inner); g.addColorStop(0.3, outer); g.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c);
}
class Weld {
  constructor(scene, clip) {
    const P = clip.info.points; this.wt = P.map((p) => p[6]);
    const bead = new THREE.CapsuleGeometry(0.0055, 0.05, 3, 8); bead.rotateZ(Math.PI / 2);
    this.cool = new THREE.InstancedMesh(bead, new THREE.MeshStandardMaterial({ color: 0x9aa0a8, metalness: 0.8, roughness: 0.35 }), P.length);
    this.hot = new THREE.InstancedMesh(bead, new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }), 40);
    this.mats = P.map((p) => {
      const tv = new THREE.Vector3(p[3], p[4], p[5]).normalize();
      const off = new THREE.Vector3(0, 0, 1).cross(tv).normalize();
      const pos = new THREE.Vector3(p[0], p[1], p[2] + 0.004);
      return new THREE.Matrix4().compose(pos, new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 0, 0), tv), new THREE.Vector3(1, 1, 1));
    });
    this.mats.forEach((m, i) => this.cool.setMatrixAt(i, m));
    this.cool.count = 0; this.hot.count = 0; scene.add(this.cool, this.hot);
    const pend = clip.info.pending, pos = new Float32Array(pend.length * 6);
    pend.forEach((p, i) => { const h = 0.022; pos.set([p[0] - p[3] * h, p[1] - p[4] * h, p[2] - p[5] * h + 0.003, p[0] + p[3] * h, p[1] + p[4] * h, p[2] + p[5] * h + 0.003], i * 6); });
    const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.pend = new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: 0xe85a0c, transparent: true, opacity: 0.95 })); scene.add(this.pend);
    this.arcLight = new THREE.PointLight(0xcfe2ff, 0, 2.4, 2); this.pool = new THREE.PointLight(0xff8a3c, 0, 1.2, 2);
    this.arcSpr = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex('rgba(255,255,255,1)', 'rgba(190,222,255,0.85)'), depthWrite: false, toneMapped: false }));
    scene.add(this.arcLight, this.pool, this.arcSpr);
    this.SP = 90; const sp = new Float32Array(this.SP * 3).fill(-50); const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
    this.sparks = new THREE.Points(sg, new THREE.PointsMaterial({ color: new THREE.Color(0xff7a14), size: 0.011, transparent: true, depthWrite: false, toneMapped: false }));
    this.sv = new Float32Array(this.SP * 3); this.sl = new Float32Array(this.SP); scene.add(this.sparks);
  }
  update(t, st, robot, dt) {
    let n = 0; for (let k = 0; k < this.wt.length; k++) if (this.wt[k] <= t) n++;
    let c = 0, h = 0; const col = new THREE.Color();
    for (let k = 0; k < this.wt.length; k++) {
      if (this.wt[k] > t) continue;
      this.cool.setMatrixAt(c++, this.mats[k]);
      const age = t - this.wt[k];
      if (age < 30 && h < 40) { const a = 1 - age / 30; col.setRGB(0.4 + 3 * a, 0.14 + 1.2 * a * a, 0.04 + 0.2 * a * a); this.hot.setMatrixAt(h, this.mats[k]); this.hot.setColorAt(h, col); h++; }
    }
    this.cool.count = c; this.cool.instanceMatrix.needsUpdate = true;
    this.hot.count = h; this.hot.instanceMatrix.needsUpdate = true; if (this.hot.instanceColor) this.hot.instanceColor.needsUpdate = true;
    const tcp = robot.tcp(), ax = robot.axis(), arc = st.arc, fl = arc ? 0.75 + 0.5 * Math.random() : 0;
    this.arcLight.intensity = 0.55 * fl; this.pool.intensity = 0.6 * fl;
    this.arcLight.position.copy(tcp).addScaledVector(ax, -0.04); this.pool.position.copy(tcp);
    this.arcSpr.visible = arc; this.arcSpr.position.copy(tcp); const s = 0.05 + 0.04 * Math.random(); this.arcSpr.scale.set(s, s, 1);
    const p = this.sparks.geometry.attributes.position.array, v = this.sv, l = this.sl;
    for (let i = 0; i < this.SP; i++) {
      if (l[i] > 0) { l[i] -= dt; v[i * 3 + 2] -= 9.8 * dt; for (let k = 0; k < 3; k++) p[i * 3 + k] += v[i * 3 + k] * dt; if (l[i] <= 0 || p[i * 3 + 2] < 0) { l[i] = 0; p[i * 3 + 2] = -50; } }
      else if (arc && Math.random() < 0.12) {
        l[i] = 0.2 + Math.random() * 0.45; p[i * 3] = tcp.x; p[i * 3 + 1] = tcp.y; p[i * 3 + 2] = tcp.z;
        const d = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() * 0.9).normalize().addScaledVector(ax, -0.5).normalize(), sp = 0.6 + Math.random() * 1.5;
        v[i * 3] = d.x * sp; v[i * 3 + 1] = d.y * sp; v[i * 3 + 2] = d.z * sp;
      }
    }
    this.sparks.geometry.attributes.position.needsUpdate = true;
  }
}
export async function mount(host, { base, labels = {}, onPhase, onStop, force = false, clip: clipName = 'clip', speed = SPEED, view, span, canvas: given, get = plain } = {}) {
  const json = (f) => get(base + f).then((b) => JSON.parse(new TextDecoder().decode(b)));
  const pull = (small, full) => { const d = light() && clipName === 'clip' ? small().catch(full) : full(); d.catch(() => {}); return d; };
  const stageData = pull(() => loadLight(base + 'clip-m.rz', get).then((c) => ({ hull: c.hull, clipInfo: c.info, frames: c.frames })),
    () => Promise.all([json('hull.json'), json(clipName + '.json'), load(base + clipName + '.bin', get)]).then(([hull, clipInfo, frames]) => ({ hull, clipInfo, frames })));
  const robotData = pull(() => loadLight(base + 'robot-m.rz', get).then((r) => ({ rInfo: r.info, geos: () => geosLight(r) })),
    () => Promise.all([json('robot.json'), load(base + 'robot.bin', get)]).then(([rInfo, ab]) => ({ rInfo, geos: () => geosFrom(rInfo, ab) })));
  const breathe = () => new Promise((r) => setTimeout(r, 0));
  const canvas = given || document.createElement('canvas'); host.querySelector('[data-stage]').appendChild(canvas);
  const mobile = matchMedia('(max-width: 760px)').matches;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); renderer.debug.checkShaderErrors = false;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = !mobile; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0xc3c8cd); scene.fog = new THREE.Fog(0xc3c8cd, 6, 13);
  const env = envMap(renderer, base, get); env.catch(() => {}); scene.environmentIntensity = 0.34;
  await breathe();
  const cam = new THREE.PerspectiveCamera(34, 16 / 9, 0.05, 60); cam.up.set(0, 0, 1);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x777d84, 0.55));
  const key = new THREE.DirectionalLight(0xfff4e6, 2.3); key.position.set(3.2, -2.2, 4.5); key.target.position.set(0.7, 1.7, 0);
  key.castShadow = !mobile; key.shadow.mapSize.set(2048, 2048); Object.assign(key.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3, near: 0.5, far: 12 }); key.shadow.bias = -0.0004; key.shadow.normalBias = 0.01;
  scene.add(key, key.target);
  const rim = new THREE.DirectionalLight(0xe6ecff, 0.5); rim.position.set(-2.5, 4, 2.5); scene.add(rim);
  const ground = new THREE.Mesh(new THREE.CircleGeometry(9, 48), new THREE.MeshStandardMaterial({ color: 0x9da3a9, roughness: 1 })); ground.position.z = -0.016; ground.receiveShadow = true; scene.add(ground);
  const { hull, clipInfo, frames } = await stageData; await breathe();
  const hullG = buildHull(hull); scene.add(hullG);
  const faders = hullG.userData.faders, _d = new THREE.Vector3();
  const fadeHull = () => {
    for (const f of faders) {
      const s1 = _d.copy(cam.position).sub(f.c).dot(f.n), s2 = _d.copy(controls.target).sub(f.c).dot(f.n);
      const want = s1 * s2 < 0 ? 0.05 : 1;
      f.a += (want - f.a) * 0.18;
      f.mat.opacity = f.a; f.mat.depthWrite = f.a > 0.9; f.em.opacity = 0.5 * Math.max(f.a, 0.24);
    }
  };
  const clip = new Clip(clipInfo, frames), weld = new Weld(scene, clip), M = mats(mobile);
  await breathe(); await precompile(renderer, scene, cam, env, [M.alu, M.carbon, ...hullG.children.map((x) => x.material)]);
  const { rInfo, geos } = await robotData, robot = new Robot(rInfo, geos(), M); scene.add(robot.root); await breathe();
  const tmat = new THREE.MeshStandardMaterial({ color: 0x15181c, roughness: 0.6, metalness: 0.15 });
  const tether = new THREE.Mesh(new THREE.BufferGeometry(), tmat); tether.castShadow = true; scene.add(tether);
  const hose = new THREE.Mesh(new THREE.BufferGeometry(), tmat); scene.add(hose);
  const TH = hull.tether, via = clip.info.tether_via || [];
  const lieZ = (x, y) => { let z = TH.r; for (const [ly, x0, x1, top, hw] of TH.longs) if (x > x0 && x < x1 && Math.abs(y - ly) < hw + TH.r) z = Math.max(z, top + TH.r); return z; };
  const drape = (t, gland, back) => {
    const ent = TH.entry.map((q) => new THREE.Vector3(...q)), wp = [ent[ent.length - 1]];
    for (const [tv, c] of via) if (t >= tv) wp.push(new THREE.Vector3(c[0], c[1], c[2] + TH.r));
    wp.push(gland.clone().addScaledVector(back, 0.38).setZ(TH.r));
    wp.push(gland);
    const S = [], fix = [];
    for (let k = 0; k < wp.length - 1; k++) {
      const a = wp[k], b = wp[k + 1], n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 0.03));
      for (let i = k ? 1 : 0; i <= n; i++) { S.push(a.clone().lerp(b, i / n)); fix.push(i === 0 || i === n); }
    }
    const g = S.map((q) => lieZ(q.x, q.y));
    S.forEach((q, i) => { if (!fix[i]) q.z = g[i]; });
    for (let it = 0; it < 160; it++) for (let i = 1; i < S.length - 1; i++) if (!fix[i]) S[i].z = Math.max(g[i], (S[i - 1].z + S[i + 1].z) / 2 - 0.004);
    return ent.slice(0, -1).concat(S);
  };
  const controls = new OrbitControls(cam, canvas);
  const hv = view || hull.view || { pos: [2.75, 0.15, 1.95], tgt: [0.72, 1.62, 0.12] };
  const off = new THREE.Vector3(...(hv.off || [1.6, 1.95, 1.45])), fol = new THREE.Vector3(), _b = new THREE.Vector3(), _s = new THREE.Vector3(); let folT = -1e9;
  const follow = (st, t, dt) => {
    _b.set(st.p[0], st.p[1], 0.33); _s.copy(fol);
    if (Math.abs(t - folT) > 3) { if (folT < -1e8) { fol.copy(_b); controls.target.copy(_b); cam.position.copy(_b).add(off); folT = t; return; } fol.copy(_b); }
    else fol.lerp(_b, 1 - Math.exp(-dt * 2.2));
    folT = t; _s.subVectors(fol, _s); cam.position.add(_s); controls.target.add(_s);
  };
  const resetView = () => { controls.target.copy(fol); cam.position.copy(fol).add(off); controls.update(); };
  Object.assign(controls, { enableDamping: true, dampingFactor: 0.08, enablePan: false, minDistance: 0.8, maxDistance: 7, maxPolarAngle: Math.PI * 0.49, rotateSpeed: 0.7, zoomSpeed: 0.8 });
  resetView(); canvas.addEventListener('dblclick', resetView);
  canvas.style.touchAction = 'pan-y';
  controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_ROTATE };
  const size = () => { const w = canvas.parentElement.clientWidth, h = canvas.parentElement.clientHeight; renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); };
  new ResizeObserver(size).observe(canvas.parentElement); size();
  const t0 = span ? span[0] : 0, tb = span ? span[0] : START, t1 = span ? span[1] : clip.dur;
  let t = tb, playing = true, shown = false, visible = true, last = performance.now(), hoseAt = 0, tetAt = -1, tetNow = 0, lastPhase = '', lastStep = -2;
  const fade = host.querySelector('[data-fade]');
  const btn = host.querySelector('[data-play]');
  btn && btn.addEventListener('click', () => { playing = !playing; btn.setAttribute('aria-pressed', String(!playing)); btn.textContent = playing ? labels.pause : labels.play; });
  new IntersectionObserver((es) => es.forEach((e) => { visible = e.isIntersecting; })).observe(host);
  document.addEventListener('visibilitychange', () => { last = performance.now(); });
  const hint = dragHint(canvas.parentElement, { canvas, cam, controls });
  const G = guard({ renderer, host, canvas, onStop: (why) => { hint.done(); onStop && onStop(why); } }); if (force) G.resume();
  const frame = (now) => {
    if (G.stopped) return;
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (!visible) { G.reset(); return; }
    G.frame(now); if (G.stopped) return;
    if (playing) { t += dt * speed; if (t > t1) t = t0; }
    const st = clip.sample(t);
    robot.update(st, now / 1000); follow(st, t, dt);
    weld.update(t, st, robot, playing ? dt : 0);
    tether.visible = clip.info.tether_snaps > 0 || !!TH;
    if (TH) {
      if (now - tetNow > 90) { tetNow = now; const pts = drape(t, robot.glandWorld(), new THREE.Vector3().setFromMatrixColumn(robot.Tb, 0).setZ(0).normalize().negate()); tether.geometry.dispose(); tether.geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'centripetal'), Math.min(400, pts.length * 2), TH.r, 7, false); }
    } else if (tether.visible && (tetAt !== st.tet[0] || st.tet[2] > 0)) {
      const pts = clip.tether(st.tet); pts.push(robot.glandWorld());
      tether.geometry.dispose(); tether.geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), Math.min(120, pts.length * 2), 0.012, 6, false); tetAt = st.tet[0];
    }
    if (SHOW_HOSE && now - hoseAt > 60) {
      hoseAt = now; const A6 = robot.T6, Tb = robot.Tb, P = (T, x, y, z) => new THREE.Vector3(x, y, z).applyMatrix4(T);
      const c = new THREE.CatmullRomCurve3([P(Tb, -0.2, 0.04, 0.0), P(Tb, -0.16, 0.06, 0.12), P(robot.armL[2].matrix, 0.2, 0.07, -0.12), P(robot.armL[3].matrix, 0.2, 0.07, 0), P(A6, 0.04, 0.0, 0.04)]);
      hose.geometry.dispose(); hose.geometry = new THREE.TubeGeometry(c, 40, 0.01, 6, false);
    }
    if (fade) {
      let o = t > clip.dur - 4 ? (t - (clip.dur - 4)) / 4 : t < 2 ? 1 - t / 2 : 0;
      for (const c of clip.info.cuts || []) o = Math.max(o, 1 - Math.abs(t - c) / 2.5);
      fade.style.opacity = String(o);
    }
    if (st.phase !== lastPhase || st.step !== lastStep) { lastPhase = st.phase; lastStep = st.step; onPhase && onPhase(st.phase, st.step); }
    hint.tick(now); controls.update(); fadeHull(); renderer.render(scene, cam);
    if (!shown) { shown = true; host.classList.add('ready'); }
  };
  host.__d3 = { cam, controls, robot, clip, renderer, scene, seek: (x) => { t = x; }, pause: (v) => { playing = !v; }, get t() { return t; } };
  await breathe(); await renderer.compileAsync(scene, cam);
  last = performance.now(); requestAnimationFrame(frame);
  return { resume() { G.resume(); last = performance.now(); requestAnimationFrame(frame); } };
}
export { Robot, geosFrom, geosLight, mats, LEGS };
