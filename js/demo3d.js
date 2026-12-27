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
// A small, static deck contact map uses the actual plate footprints. The
// strakes and bulkheads still cast and receive the normal WebGL shadows.
function deckContact(group) {
  const deck = group.children.find(m => m.userData.kind === 'floor');
  if (!deck) return;
  const geo = deck.geometry; geo.computeBoundingBox();
  const { min, max } = geo.boundingBox, sx = max.x - min.x, sy = max.y - min.y;
  const w = 384, h = Math.round(w * sy / sx), data = new Uint8Array(4 * w * h).fill(255);
  for (const mesh of group.children) {
    if (!mesh.isMesh || mesh === deck) continue;
    mesh.geometry.computeBoundingBox();
    const a = mesh.geometry.boundingBox.min, b = mesh.geometry.boundingBox.max;
    if (a.z > 0.06) continue;
    const x0 = Math.max(0, Math.floor((a.x - min.x - 0.4) * w / sx));
    const x1 = Math.min(w, Math.ceil((b.x - min.x + 0.4) * w / sx));
    const y0 = Math.max(0, Math.floor((a.y - min.y - 0.4) * h / sy));
    const y1 = Math.min(h, Math.ceil((b.y - min.y + 0.4) * h / sy));
    for (let j = y0; j < y1; j++) for (let i = x0; i < x1; i++) {
      const x = min.x + (i + 0.5) * sx / w, y = min.y + (j + 0.5) * sy / h;
      const d = Math.hypot(Math.max(0, a.x - x, x - b.x), Math.max(0, a.y - y, y - b.y), a.z);
      const k = (j * w + i) * 4;
      data[k] = data[k + 1] = data[k + 2] = data[k] * (1 - 0.56 * Math.exp(-d / 0.078));
    }
  }
  const { position, uv } = geo.attributes;
  for (let i = 0; i < position.count; i++) uv.setXY(i, (position.getX(i) - min.x) / sx, (position.getY(i) - min.y) / sy);
  const map = new THREE.DataTexture(data, w, h, THREE.RGBAFormat);
  map.magFilter = map.minFilter = THREE.LinearFilter; map.needsUpdate = true; deck.material.map = map;
}
function buildHull(h) {
  const g = new THREE.Group();
  const C = { floor: 0xa9aeb3, tbar: 0x9aa1a8, wall: 0xb3b8bc, end: 0xb3b8bc, flange: 0x9aa1a8, stiff: 0xa2a8ae, collar: 0x959ca3 };
  const edgeMat = new THREE.LineBasicMaterial({ color: 0x4d555d, transparent: true, opacity: 0.5, depthWrite: false });
  for (const p of h.plates) {
    const sh = new THREE.Shape(p.outline.map(([a, b]) => new THREE.Vector2(a, b)));
    for (const ho of p.holes) sh.holes.push(new THREE.Path(ho.map(([a, b]) => new THREE.Vector2(a, b))));
    const geo = new THREE.ExtrudeGeometry(sh, { depth: p.t, bevelEnabled: false, curveSegments: 1 });
    const m = new THREE.Matrix4().makeBasis(new THREE.Vector3(...p.u), new THREE.Vector3(...p.v), new THREE.Vector3(...p.n)).setPosition(...p.o);
    geo.applyMatrix4(m);
    const mat = new THREE.MeshStandardMaterial({ color: C[p.kind] || 0x555b63, metalness: 0, roughness: 0.82 });
    if (p.kind !== 'floor') {
      const { position, normal } = geo.attributes;
      const tint = new Float32Array(position.count * 3);
      for (let i = 0; i < position.count; i++) {
        const height = position.getZ(i);
        const face = Math.abs(normal.getX(i) * p.n[0] + normal.getY(i) * p.n[1] + normal.getZ(i) * p.n[2]);
        const value = (0.57 + 0.43 * Math.min(1, height / 1.70)) * (face > 0.95 ? 1 : 0.70);
        tint.set([value * 0.93, value * 0.97, value], i * 3);
      }
      geo.setAttribute('color', new THREE.BufferAttribute(tint, 3)); mat.vertexColors = true;
    }
    const mesh = new THREE.Mesh(geo, mat); mesh.castShadow = true; mesh.receiveShadow = true; g.add(mesh);
    const em = edgeMat.clone(); const edges = new THREE.LineSegments(rims(p, m), em); g.add(edges);
    mesh.userData.plate = g.children.length / 2 - 1;
    mesh.userData.kind = p.kind;
  }
  deckContact(g);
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
  constructor(info, geos, M, registerDeck = true) {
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
    // The separate anatomy viewer uses a nominal standing pose. Only that
    // viewer needs deck registration. Play back authored poses as supplied.
    this.solids = [];
    if (registerDeck) for (const group of this.root.children) for (const mesh of group.children) {
      if (mesh.material.transparent) continue;
      mesh.geometry.computeBoundingBox();
      this.solids.push({ group, box: mesh.geometry.boundingBox, xyz: mesh.geometry.attributes.position.array });
    }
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
      r.material.opacity = on ? 0.9 : 0;
      const s = on ? 1 + 0.06 * Math.sin(now * 5 + li) : 1; r.scale.set(s, s, 1);
    });
    const T = this.Tb.clone().multiply(this.mount);
    this.armL[0].matrix.copy(T); this.armL[0].matrixWorldNeedsUpdate = true;
    for (let k = 0; k < 6; k++) { T.multiply(this.armO[k]).multiply(_r.makeRotationZ(st.arm[k])); this.armL[k + 1].matrix.copy(T); this.armL[k + 1].matrixWorldNeedsUpdate = true; }
    this.T6.copy(T); this.Ttool.copy(T).multiply(this.toolM);
    let low = 0;
    for (const { group, box, xyz } of this.solids) {
      const m = group.matrix.elements, a = m[2], b = m[6], c = m[10], z = m[14];
      if (z + a * (a < 0 ? box.max.x : box.min.x) + b * (b < 0 ? box.max.y : box.min.y) +
          c * (c < 0 ? box.max.z : box.min.z) >= low) continue;
      for (let i = 0; i < xyz.length; i += 3) low = Math.min(low, z + a * xyz[i] + b * xyz[i + 1] + c * xyz[i + 2]);
    }
    // One rigid offset, including the arc, cable socket and inspection anchors.
    if (low < 0) {
      for (const g of this.root.children) g.matrix.elements[14] -= low;
      for (const m of [this.Tb, this.T6, this.Ttool]) m.elements[14] -= low;
    }
  }
  tcp() { return new THREE.Vector3().setFromMatrixPosition(this.Ttool); }
  axis() { return new THREE.Vector3().setFromMatrixColumn(this.Ttool, 2); }
  glandWorld() { return this.gland.clone().applyMatrix4(this.Tb); }
}
class Clip {
  constructor(info, ab) {
    this.info = info; this.cols = info.cols; this.nc = info.cols.length; this.n = info.n;
    const own = ab instanceof Float32Array;
    if (info.frames_bytes !== this.nc * this.n * 4 ||
        ab.byteLength !== info.frames_bytes + info.tether_snaps * info.tether_nodes * 6) {
      throw new Error('Motion and timing data do not match');
    }
    this.F = own ? ab : new Float32Array(ab, 0, this.n * this.nc);
    this.TS = own ? new Int16Array(0) : new Int16Array(ab, info.frames_bytes, info.tether_snaps * info.tether_nodes * 3);
    this.C = Object.fromEntries(info.cols.map((c, i) => [c, i]));
    this.T = new Float64Array(this.n); for (let i = 0; i < this.n; i++) this.T[i] = this.F[i * this.nc];
    this.dur = info.duration;
    if (!Number.isFinite(this.dur) || this.dur <= 0 ||
        Math.abs(this.T[this.n - 1] - this.dur) > 0.01 ||
        this.T.some((v, i, a) => !Number.isFinite(v) || (i > 0 && v <= a[i - 1]))) {
      throw new Error('Invalid motion timeline');
    }
    this.steps = info.steps || [];
    // Cut times were rounded separately from the compressed frame timestamps.
    this.cuts = new Map();
    for (const cut of info.cuts || []) {
      const j = this.T.findIndex(x => x >= cut - 0.002);
      if (j > 0 && this.T[j] - cut < 0.1) this.cuts.set(j - 1, cut);
    }
    this.tid = new Int32Array(this.n); let last = 0;
    for (let i = 0; i < this.n; i++) { const k = this.F[i * this.nc + this.C.tether]; if (k >= 0) last = k | 0; this.tid[i] = last; }
  }
  idx(t) { const T = this.T; let lo = 0, hi = this.n - 1; if (t <= T[0]) return 0; if (t >= T[hi]) return hi; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (T[m] <= t) lo = m; else hi = m; } return lo; }
  sample(t) {
    let i = this.idx(t), j = Math.min(i + 1, this.n - 1);
    if (this.cuts.has(i)) { if (t >= this.cuts.get(i)) i = j; else j = i; }
    const F = this.F, nc = this.nc, C = this.C;
    const a = this.T[j] > this.T[i] ? Math.min(1, Math.max(0, (t - this.T[i]) / (this.T[j] - this.T[i]))) : 0;
    const v = (c) => F[i * nc + C[c]] * (1 - a) + F[j * nc + C[c]] * a, d = (c) => F[i * nc + C[c]];
    const sg = Math.sign(['qw', 'qx', 'qy', 'qz'].reduce((s, c) => s + F[i * nc + C[c]] * F[j * nc + C[c]], 0)) || 1;
    let q = ['qw', 'qx', 'qy', 'qz'].map((c) => F[i * nc + C[c]] * (1 - a) + F[j * nc + C[c]] * a * sg); const qn = Math.hypot(...q); q = q.map((x) => x / qn);
    const ang = (c) => { const x = F[i * nc + C[c]], y = F[j * nc + C[c]]; return x + Math.atan2(Math.sin(y - x), Math.cos(y - x)) * a; };
    return {
      t, bracket: [i, j, a], p: [v('bx'), v('by'), v('bz')], q,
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
    this.gap = clip.info.arc_gap || 0;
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
    this.cool.frustumCulled = this.hot.frustumCulled = false;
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
    this.sparks.frustumCulled = false;
  }
  update(t, st, robot, dt) {
    if (this.lastTime !== undefined && (t < this.lastTime || Math.abs(t - this.lastTime) > 1)) {
      this.sl.fill(0); this.sparks.geometry.attributes.position.array.fill(-50);
    }
    this.lastTime = t;
    let c = 0, h = 0; const col = new THREE.Color();
    for (let k = 0; k < this.wt.length; k++) {
      if (this.wt[k] > t) continue;
      this.cool.setMatrixAt(c++, this.mats[k]);
      const age = t - this.wt[k];
      if (this.wt[k] >= 0 && age < 30 && h < 40) { const a = 1 - age / 30; col.setRGB(0.4 + 3 * a, 0.14 + 1.2 * a * a, 0.04 + 0.2 * a * a); this.hot.setMatrixAt(h, this.mats[k]); this.hot.setColorAt(h, col); h++; }
    }
    this.cool.count = c; this.cool.instanceMatrix.needsUpdate = true;
    this.hot.count = h; this.hot.instanceMatrix.needsUpdate = true; if (this.hot.instanceColor) this.hot.instanceColor.needsUpdate = true;
    const ax = robot.axis().normalize(), tcp = robot.tcp().addScaledVector(ax, this.gap);
    const arc = st.arc, fl = arc ? 0.75 + 0.5 * Math.random() : 0;
    this.arcLight.intensity = 0.55 * fl; this.pool.intensity = 0.6 * fl;
    this.arcLight.position.copy(tcp).addScaledVector(ax, -0.04); this.pool.position.copy(tcp);
    this.arcSpr.visible = arc; this.arcSpr.position.copy(tcp); const s = 0.05 + 0.04 * Math.random(); this.arcSpr.scale.set(s, s, 1);
    const p = this.sparks.geometry.attributes.position.array, v = this.sv, l = this.sl;
    for (let i = 0; i < this.SP; i++) {
      if (l[i] > 0) { l[i] -= dt; v[i * 3 + 2] -= 9.8 * dt; for (let k = 0; k < 3; k++) p[i * 3 + k] += v[i * 3 + k] * dt; if (l[i] <= 0 || p[i * 3 + 2] < 0) { l[i] = 0; p[i * 3 + 2] = -50; } }
      else if (arc && dt > 0 && Math.random() < 0.12) {
        l[i] = 0.2 + Math.random() * 0.45; p[i * 3] = tcp.x; p[i * 3 + 1] = tcp.y; p[i * 3 + 2] = tcp.z;
        const d = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() * 0.9).normalize().addScaledVector(ax, -0.5).normalize(), sp = 0.6 + Math.random() * 1.5;
        v[i * 3] = d.x * sp; v[i * 3 + 1] = d.y * sp; v[i * 3 + 2] = d.z * sp;
      }
    }
    this.sparks.geometry.attributes.position.needsUpdate = true;
  }
}
function tetherShape(hull, via, local) {
  const TH = hull.tether;
  // Keep the tube (not just its centre line) above the flange and sill.
  // Include a sample interval of clearance for the spline on either side.
  const pitch = 0.024;
  const lieZ = (x, y) => {
    const radius = TH.r + 0.0025; // allow for spline undershoot between samples
    let z = radius;
    const support = (d, extra, height) => {
      const u = Math.min(1, Math.max(0, 1 - (d - extra - TH.r - pitch) / 0.22));
      z = Math.max(z, radius + height * u * u * (3 - 2 * u));
    };
    for (const [ly, x0, x1, top, hw] of TH.longs) {
      if (x > x0 && x < x1) support(Math.abs(y - ly), hw, top);
    }
    for (const [, [cx, cy, sill]] of via) {
      support(Math.abs(y - cy), pitch, sill + 0.004 + 2 * (x - cx) ** 2);
    }
    return z;
  };
  const entry = TH?.entry.map(q => new THREE.Vector3(...q));
  if (entry && hull.roller && entry.length === 5) {
    const { a, r } = hull.roller, bend = [], radius = r + TH.r + 0.004;
    const x = entry[0].x, y = a[1] + radius;
    entry[0].z = a[2] + radius;
    for (let j = 0; j <= 8; j++) {
      const angle = j * Math.PI / 16;
      bend.push(new THREE.Vector3(x, a[1] + radius * Math.sin(angle), a[2] + radius * Math.cos(angle)));
    }
    // Tangent guides prevent the long hanging span from bowing into the wall.
    const drop = entry[3].clone(); drop.y = Math.max(drop.y, TH.r + 0.014);
    bend.push(new THREE.Vector3(x, y, a[2] - 0.06), new THREE.Vector3(x, y, a[2] - 0.14));
    for (let z = a[2] - 0.4; z > 0.16; z -= 0.2) bend.push(new THREE.Vector3(x, drop.y, z));
    bend.push(new THREE.Vector3(x, drop.y, 0.11), drop);
    entry.splice(1, 3, ...bend);
  }
  const drape = (gland, back) => {
    const wp = [entry[entry.length - 1]];
    // The mounting datum is inside the rear fitting. End at its outer face
    // and keep the last run tangent to the outlet, even when crouching.
    const socket = gland.clone().addScaledVector(back, 0.0357);
    const guide = (x, y) => wp.push(new THREE.Vector3(x, y, TH.r));
    const portal = via[0]?.[1];
    if (back.x < -0.9 && portal) {
      // Sideways beam crossing. Route around the outside rear foot.
      const x = socket.x - 0.71, y = socket.y;
      guide(x + 0.2, 0.38); guide(x + 0.05, 0.53); guide(x, 0.7);
      guide(x, y - 0.18); guide(x + 0.055, y - 0.055); guide(x + 0.18, y);
    } else if (back.x > 0.9 && portal && socket.y > portal[1]) {
      // Welding station. Keep the slack clear of the two planted feet.
      const [x, y] = portal;
      guide(x, y); guide(x + 0.025, y + 0.145); guide(x + 0.3, y + 0.235);
      guide(x + 0.49, y + 0.35); guide(x + 0.51, socket.y - 0.10);
      guide(x + 0.45, socket.y - 0.023); guide(x + 0.36, socket.y);
    }
    // Through the opening the cable runs between the rear feet. The sill
    // constrains the whole span, so crossing it never switches waypoints.
    wp.push(socket.clone().addScaledVector(back, 0.1), socket);
    const S = [wp[0].clone()];
    // Keep each span's sample count fixed as the robot moves, even when
    // it reverses direction. Round the turns on the floor before lifting.
    const counts = wp.length === 3 ? [146, 5] : back.x < 0
      ? [24, 10, 8, 66, 7, 7, 20, 5]
      : [133, 7, 13, 10, 7, 5, 5, 12, 5];
    for (let k = 0; k < counts.length; k++) {
      for (let i = 1; i <= counts[k]; i++) {
        const u = i / counts[k], p = wp[k].clone().lerp(wp[k + 1], u);
        // The side run leaves the vertical drop in the Y direction.
        // Round the turn before heading across the deck so the inside
        // surface of the tube cannot fold back over the previous ring.
        if (k === 0 && back.x < -0.9 && portal) {
          p.x = wp[0].x + (wp[1].x - wp[0].x) * u * u;
          p.y += u * (1 - u) * 0.08;
        }
        S.push(p);
      }
    }
    const end = S.length - 1;
    for (let pass = 0; pass < 9; pass++) {
      for (let i = 1; i < end; i++) {
        const a = S[i - 1], b = S[i], c = S[i + 1];
        b.x += (a.x + c.x - 2 * b.x) * 0.25;
        b.y += (a.y + c.y - 2 * b.y) * 0.25;
      }
    }
    // Lift into the fitting with a smooth horizontal lead. The deck, sill
    // and flanges bound the curve from below while the free spans relax.
    let distance = 0;
    const ground = new Float64Array(S.length);
    for (let i = end; i >= 0; i--) {
      const p = S[i], q = S[i + 1];
      if (q) distance += Math.hypot(p.x - q.x, p.y - q.y);
      const u = Math.max(0, Math.min(1, (0.39 - distance) / 0.33));
      ground[i] = lieZ(p.x, p.y);
      p.z = ground[i] + (socket.z - ground[i]) * u * u * (3 - 2 * u);
    }
    for (let pass = 0; pass < 16; pass++) {
      for (let i = 1; i < end - 2; i++) {
        const h = (S[i - 1].z + S[i + 1].z) * 0.5;
        S[i].z = Math.max(ground[i], (S[i].z + h) * 0.5);
      }
    }
    return entry.slice(0, -1).concat(S);
  };
  // Each key uses the same ring count and topology. Between consecutive
  // keys interpolate the actual tube vertices, with the same cut rules as
  // the robot. The cache holds only the last few body positions.
  const cache = new Map();
  return (clip, i) => {
    const f = clip.F, p = i * clip.nc, key = f.subarray(p + 1, p + 8).join(',');
    if (cache.has(key)) return cache.get(key);
    const q = new THREE.Quaternion(f[p + 5], f[p + 6], f[p + 7], f[p + 4]).normalize();
    const root = new THREE.Vector3(f[p + 1], f[p + 2], f[p + 3]);
    const gland = local.clone().applyQuaternion(q).add(root);
    const back = new THREE.Vector3(-1, 0, 0).applyQuaternion(q).setZ(0).normalize();
    const curve = new THREE.CatmullRomCurve3(drape(gland, back), false, 'centripetal');
    curve.arcLengthDivisions = 480;
    const geometry = new THREE.TubeGeometry(curve, 320, TH.r, 8, false);
    if (cache.size >= 4) cache.delete(cache.keys().next().value);
    cache.set(key, geometry);
    return geometry;
  };
}
function animateTether(mesh, shape) {
  const geometry = mesh.geometry;
  mesh.frustumCulled = false;
  let prevA, prevB, prevU;
  return (clip, [i, j, u]) => {
    const a = shape(clip, i), b = shape(clip, j);
    if (a === prevA && b === prevB && (a === b || u === prevU)) return;
    prevA = a; prevB = b; prevU = u;
    if (!geometry.index) geometry.setIndex(a.index);
    for (const name of ['position', 'normal']) {
      const left = a.attributes[name], right = b.attributes[name];
      if (!geometry.attributes[name]) geometry.setAttribute(name, left.clone());
      const dst = geometry.attributes[name];
      if (a === b) dst.array.set(left.array);
      else for (let k = 0; k < dst.array.length; k++) dst.array[k] = left.array[k] * (1 - u) + right.array[k] * u;
      dst.needsUpdate = true;
    }
  };
}

export async function mount(host, { base, labels = {}, onPhase, onStop, force = false, clip: clipName = 'clip', speed = SPEED, view, span, canvas: given, get = plain } = {}) {
  // A cached frame stream may outlive the JSON timing file on Pages. Retry
  // just the stale asset under the revision of the current HTML.
  const revision = host.dataset.motion, sizes = JSON.parse(host.dataset.kb || '{}');
  const motionGet = async url => {
    const name = url.split('/').pop(), expected = sizes[name]?.[0];
    const bytes = await get(url);
    if (!revision || !expected || bytes.byteLength === expected) return bytes;
    return plain(url + '?v=' + revision);
  };
  const json = (f) => (f === clipName + '.json' ? motionGet : get)(base + f).then((b) => JSON.parse(new TextDecoder().decode(b)));
  const pull = (small, full) => { const d = light() && clipName === 'clip' ? small().catch(full) : full(); d.catch(() => {}); return d; };
  const stageData = pull(() => loadLight(base + 'clip-m.rz', motionGet).then((c) => ({ hull: c.hull, clipInfo: c.info, frames: c.frames })),
    () => Promise.all([json('hull.json'), json(clipName + '.json'), load(base + clipName + '.bin', motionGet)]).then(([hull, clipInfo, frames]) => ({ hull, clipInfo, frames })));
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
  const cam = new THREE.PerspectiveCamera(38, 16 / 9, 0.02, 60); cam.up.set(0, 0, 1);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x777d84, 0.55));
  const key = new THREE.DirectionalLight(0xfff4e6, 2.3); key.position.set(2.1, 2.3, 5.2); key.target.position.set(1.2, 3, 0);
  key.castShadow = !mobile; key.shadow.mapSize.set(2048, 2048); Object.assign(key.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3, near: 0.5, far: 12 }); key.shadow.bias = -0.0004; key.shadow.normalBias = 0.003;
  scene.add(key, key.target);
  const rim = new THREE.DirectionalLight(0xe6ecff, 0.5); rim.position.set(-2.5, 4, 2.5); scene.add(rim);
  const ground = new THREE.Mesh(new THREE.CircleGeometry(9, 48), new THREE.MeshStandardMaterial({ color: 0x9da3a9, roughness: 1 })); ground.position.z = -0.016; ground.receiveShadow = true; scene.add(ground);
  const { hull, clipInfo, frames } = await stageData; await breathe();
  const hullG = buildHull(hull); scene.add(hullG);
  if (revision && clipInfo.frames_bytes !== sizes['clip.bin']?.[0]) throw new Error('Stale motion data');
  const clip = new Clip(clipInfo, frames), weld = new Weld(scene, clip), M = mats(mobile);
  await breathe(); await precompile(renderer, scene, cam, env, [M.alu, M.carbon, ...hullG.children.map((x) => x.material)]);
  const { rInfo, geos } = await robotData, robot = new Robot(rInfo, geos(), M, false); scene.add(robot.root); await breathe();
  // A faint contact shadow keeps foot placement legible on phones, where
  // the adaptive renderer omits the full shadow map.
  const shadowMap = glowTex('rgba(9,14,22,.78)', 'rgba(9,14,22,.35)');
  const footprint = new THREE.CircleGeometry(0.14, 24);
  const contacts = LEGS.map(L => {
    const mat = new THREE.MeshBasicMaterial({ map: shadowMap, transparent: true, depthWrite: false });
    const mesh = new THREE.Mesh(footprint, mat);
    const sole = new THREE.Vector3(...rInfo.sole_local);
    scene.add(mesh);
    return () => {
      mesh.position.copy(sole).applyMatrix4(robot.links[L + '_foot'].matrix);
      const height = Math.max(0, mesh.position.z);
      mesh.visible = height < 0.18;
      mesh.position.z = 0.0002;
      mat.opacity = (mobile ? 0.86 : 0.55) * Math.max(0, 1 - height / 0.18);
      mesh.scale.setScalar(1 + height * 1.6);
    };
  });
  const tmat = new THREE.MeshStandardMaterial({ color: 0x15181c, roughness: 0.6, metalness: 0.15 });
  const tether = new THREE.Mesh(new THREE.BufferGeometry(), tmat); tether.castShadow = true; scene.add(tether);
  const hose = new THREE.Mesh(new THREE.BufferGeometry(), tmat); scene.add(hose);
  const via = clip.info.tether_via || [];
  const TH = hull.tether;
  const updateCable = TH && animateTether(tether, tetherShape(hull, via, robot.gland));
  const controls = new OrbitControls(cam, canvas);
  Object.assign(controls, {
    enableDamping: true, dampingFactor: 0.12, enablePan: false, minDistance: 0.65,
    maxDistance: 4.6, maxPolarAngle: Math.PI * 0.49, rotateSpeed: 0.7, zoomSpeed: 0.8,
  });
  controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_ROTATE };
  canvas.style.touchAction = 'pan-y';
  const stage = canvas.parentElement, compact = matchMedia('(max-width: 760px) and (orientation: portrait)');
  const find = name => host.querySelector('[data-' + name + ']');
  const btn = find('play'), fade = find('fade'), timeline = find('timeline'), clock = find('time');
  const passage = find('passage'), mission = find('mission'), rate = find('speed'), detail = find('detail');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const crossing = clip.steps.find(s => s[2] === 1);
  const lastCrossing = crossing && clip.T[clip.T.findIndex(v => v >= crossing[1] - 0.002) - 1];
  const start = span?.[0] ?? 0, end = span?.[1] ?? clip.dur;
  const target = new THREE.Vector3(), eye = new THREE.Vector3(), shift = new THREE.Vector3();
  const arrival = cam.clone(), departure = cam.clone();
  const hint = dragHint(stage, { canvas, cam, controls });
  let t0 = start, t1 = end, t = span ? start : START, speedNow = speed;
  let playing = !reduced.matches, close = false, shown = false, visible = true, dual = false, dirty = true, manual = false;
  let last = performance.now(), lastT = -1e9, lastPhase = '', lastStep = -2, lastShot = '';
  let hoseAt = 0, tetAt = -1, width = 1, height = 1;
  const size = () => {
    width = stage.clientWidth || 1; height = stage.clientHeight || 1;
    renderer.setSize(width, height, false);
    cam.aspect = width / height; cam.updateProjectionMatrix(); dirty = true;
  };
  new ResizeObserver(size).observe(stage); size();
  let offset = 0, drag;
  const resetView = () => { manual = false; dirty = true; offset = 0; drag = null; hint.done(); };
  find('center')?.addEventListener('click', resetView);
  const inspect = dx => { offset = Math.max(-1, Math.min(1, dx)); dirty = true; };
  canvas.addEventListener('pointerdown', e => {
    if (!close || !e.isPrimary || e.button !== 0) return;
    const box = canvas.getBoundingClientRect(), stack = compact.matches;
    const entrySide = stack ? e.clientY - box.top < box.height / 2 : e.clientX - box.left < box.width / 2;
    drag = { x: e.clientX, id: e.pointerId, start: offset, scale: (entrySide ? -2 : 2) / (stack ? box.width : box.width / 2) };
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', e => {
    if (drag?.id === e.pointerId) inspect(drag.start + (e.clientX - drag.x) * drag.scale);
  });
  canvas.addEventListener('lostpointercapture', e => { if (drag?.id === e.pointerId) drag = null; });
  canvas.addEventListener('keydown', e => {
    if (!close || !['ArrowLeft', 'ArrowRight', 'Home'].includes(e.key)) return;
    e.preventDefault();
    inspect(e.key === 'Home' ? 0 : offset + (e.key === 'ArrowLeft' ? -0.15 : 0.15));
  });
  canvas.addEventListener('dblclick', resetView);
  controls.addEventListener('start', () => { manual = true; dirty = true; });
  controls.addEventListener('change', () => { dirty = true; });
  const setPlaying = next => {
    playing = next; dirty = true; hint.done(); last = performance.now();
    if (!btn) return;
    btn.setAttribute('aria-pressed', String(!playing));
    btn.textContent = playing ? labels.pause : labels.play;
  };
  const timeText = s => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');
  const assist = find('assisted'), message = find('assist-msg');
  const en = document.documentElement.lang.startsWith('en');
  const chapters = find('chapters'), phase = find('phase');
  const milestones = {
    passage: [[36.53, '调整站姿', 'Set stance'], [59.74, '前足穿孔', 'Front feet'], [73.60, '机身通过', 'Body'],
      [149.39, '后足穿孔', 'Rear feet'], [161.95, '离开孔口', 'Clear opening']],
    assist: [[0, '前足撑壁', 'Front brace'], [24, '前足穿孔', 'Front feet'], [47.6, '收臂', 'Fold arm'],
      [58.05, '机身入孔', 'Body enters'], [89, '逐足上壁', 'Feet to wall'], [106.3, '四足撑壁', 'Four on wall'],
      [114.9, '逐足回落', 'Feet to deck'], [132.6, '机身出孔', 'Body exits'], [178.5, '调整机械臂', 'Move arm'],
      [188.5, '后足穿孔', 'Rear feet'], [211.5, '后足撑壁', 'Rear brace'], [218.5, '依次落地', 'Step down']],
  };
  let stages = [];
  const makeChapters = mode => {
    stages = milestones[mode] || [];
    if (!chapters) return;
    chapters.replaceChildren(...stages.map(([at, zh, english]) => {
      const b = document.createElement('button'), stamp = document.createElement('span');
      b.type = 'button'; stamp.textContent = timeText(at - t0);
      b.append(stamp, en ? english : zh);
      // Binary frame times are float32. A chapter must include the contact
      // state written at that key, even if its decimal label rounded down.
      const key = active.T.find(v => Math.abs(v - at) < 0.00002);
      b.addEventListener('click', () => { t = Math.max(at, key ?? at); dirty = true; last = performance.now(); });
      return b;
    }));
  };
  const note = host.parentElement.querySelector('[data-sim-note]'), braceNote = host.parentElement.querySelector('[data-brace-note]');
  let active = clip, assisted, loading, serial = 0;
  const loadAssisted = async () => {
    const id = host.dataset.wallMotion;
    const ab = await load(base + 'assisted.bin', url => plain(id ? url + '?v=' + id : url));
    const n = ab.byteLength / (4 * clip.nc);
    if (!Number.isInteger(n) || n < 2) throw new Error('Invalid assisted motion data');
    const motion = new Float32Array(ab);
    const duration = motion[(n - 1) * clip.nc];
    return new Clip({ ...clip.info, n, duration, frames_bytes: ab.byteLength, cuts: [], steps: [[0, duration, 1]] }, motion);
  };
  const setDetail = value => {
    close = value; dirty = true; offset = 0; drag = null;
    if (!detail) return;
    host.classList.toggle('detail', close);
    find('angle-hint').hidden = !close;
    if (close) {
      canvas.tabIndex = 0;
      canvas.setAttribute('aria-keyshortcuts', 'ArrowLeft ArrowRight Home');
      canvas.setAttribute('aria-label', en ? 'Close-up. Use the arrow keys to change the view, Home to reset.' : '孔口特写。左右方向键调整视角，Home 键复位。');
    } else {
      for (const attr of ['tabindex', 'aria-label', 'aria-keyshortcuts']) canvas.removeAttribute(attr);
    }
    detail.setAttribute('aria-pressed', String(value));
    detail.textContent = value ? (en ? 'Full view' : '返回全景') : (en ? 'Close-up' : '孔口特写');
  };
  detail?.addEventListener('click', () => setDetail(!close));
  const select = async mode => {
    const stamp = ++serial;
    if (message) message.hidden = true;
    if (mode === 'assist' && !assisted) {
      if (message) {
        message.hidden = false;
        message.textContent = en ? 'Loading the wall-assisted motion…' : '正在加载扶壁过孔动作…';
      }
      try {
        loading ||= loadAssisted();
        assisted = await loading;
      } catch {
        loading = null;
        if (message && serial === stamp) message.textContent = en
          ? 'Motion unavailable. Select Wall assist to retry.' : '扶壁动作加载失败，点“扶壁过孔”可重试。';
        return;
      }
      if (serial !== stamp) return;
      if (message) message.hidden = true;
    }
    const brace = mode === 'assist';
    active = brace ? assisted : clip;
    dual = mode !== 'mission';
    t0 = mode === 'passage' ? crossing[0] : brace ? 0 : start;
    t1 = mode === 'passage' ? lastCrossing : brace ? assisted.dur : end;
    t = t0; speedNow = mode === 'passage' ? 3 : speed; lastShot = ''; lastT = -1e9; lastPhase = '';
    host.classList.toggle('dual', dual); controls.enabled = !dual;
    if (note) note.hidden = brace;
    if (braceNote) braceNote.hidden = !brace;
    makeChapters(mode);
    passage?.setAttribute('aria-pressed', String(mode === 'passage'));
    assist?.setAttribute('aria-pressed', String(brace));
    mission?.setAttribute('aria-pressed', String(!dual));
    if (rate) rate.value = String(speedNow);
    if (timeline) timeline.max = (t1 - t0).toFixed(2);
    setDetail(false); resetView(); setPlaying(!reduced.matches); size();
  };
  for (const [el, mode] of [[mission, 'mission'], [passage, 'passage'], [assist, 'assist']]) {
    el?.addEventListener('click', () => select(mode));
  }
  find('replay')?.addEventListener('click', () => { t = t0; resetView(); setPlaying(true); });
  btn?.addEventListener('click', () => setPlaying(!playing));
  timeline?.addEventListener('input', () => { t = Math.min(t1, t0 + Number(timeline.value)); setPlaying(false); });
  rate?.addEventListener('change', () => { speedNow = Number(rate.value); });
  const fromLink = () => {
    if (assist && location.hash === '#manhole-assisted') select('assist');
    else if (passage && location.hash === '#manhole') select('passage');
  };
  if (reduced.matches) setPlaying(false);
  fromLink(); window.addEventListener('hashchange', fromLink);
  new IntersectionObserver(es => { visible = es[es.length - 1].isIntersecting; dirty = true; }).observe(host);
  document.addEventListener('visibilitychange', () => { last = performance.now(); dirty = true; });

  // Keep both sides of the bulkhead opaque. The paired view uses two fixed
  // cameras on the same simulation frame, including during a manual seek.
  const lens = (camera, aspect, fov) => {
    if (camera.aspect === aspect && camera.fov === fov) return;
    camera.aspect = aspect; camera.fov = fov; camera.updateProjectionMatrix();
  };
  const follow = st => {
    const [x, y] = st.p;
    const shot = view ? 'custom' : !crossing || t < crossing[0] ? 'beam' : t < 91.2 ? 'in' : t < crossing[1] ? 'out' : 'weld';
    let fov = 40;
    if (shot === 'beam') {
      target.set(x + 0.03, y, 0.28); eye.set(0.12, y - 1.06, 1.14); fov = 49;
    } else if (shot === 'in' || shot === 'out') {
      const sign = shot === 'in' ? -1 : 1;
      target.set(1.2, y, 0.41); eye.set(1.2 + sign * 0.64, y + sign * 2.29, 1.03); fov = 44;
    } else if (shot === 'weld') {
      target.set(0.78, y, 0.19 + (st.p[2] - 0.11) * 0.24); eye.set(0.39, 5.72, 1.57); fov = 39;
    } else {
      target.set(x, y, 0.33); eye.set(...(view.off || [1.6, 1.95, 1.45])).add(target);
    }
    if (lastShot !== shot) { manual = false; lastShot = shot; }
    lens(cam, width / height, fov + (width / height < 1.45 ? 3 : 0));
    if (manual) {
      shift.subVectors(target, controls.target); cam.position.add(shift);
    } else cam.position.copy(eye);
    controls.target.copy(target);
    controls.update();
    if (manual && cam.position.z < 1.85) {
      cam.position.x = Math.min(2.33, Math.max(0.07, cam.position.x));
      cam.position.y = Math.min(6.33, Math.max(0.07, cam.position.y));
      if (Math.abs(cam.position.y - 3.2) < 0.18) cam.position.y = 3.2 + (y < 3.2 ? -0.18 : 0.18);
      cam.lookAt(target);
    }
  };
  const draw = () => {
    if (!dual) { renderer.render(scene, cam); return; }
    const stack = compact.matches, w = stack ? width : width / 2, h = stack ? height / 2 : height;
    const pair = (camera, sign, left, bottom) => {
      const brace = active === assisted;
      if (close) {
        // Keep both views on the rim. Offset the two lines of sight to
        // separate a passing foot from the leg behind it in projection.
        lens(camera, w / h, brace ? 36 : 31);
        const home = sign < 0 ? 0.36 : 1.27;
        const x = home + offset * (offset < 0 ? home - 0.16 : 2.24 - home);
        camera.position.set(x, 3.2 + sign * 2.15, sign < 0 ? 1.31 : 1.50);
        camera.lookAt(1.2, 3.2, brace ? 0.8 : 0.75);
      } else {
        lens(camera, w / h, brace ? 51 : 44);
        if (brace) camera.position.set(1.2 + sign * 0.30, 3.2 + sign * 2.97, 1.36);
        else camera.position.set(1.2 + sign * 0.22, 3.2 + sign * 2.84, 1.21);
        camera.lookAt(1.2, 3.2, brace ? 0.70 : 0.37);
      }
      renderer.setViewport(left, bottom, w, h); renderer.setScissor(left, bottom, w, h);
      renderer.render(scene, camera);
    };
    renderer.setScissorTest(true);
    pair(arrival, -1, 0, stack ? h : 0); pair(departure, 1, stack ? 0 : w, 0);
    renderer.setScissorTest(false); renderer.setViewport(0, 0, width, height);
  };
  const G = guard({ renderer, host, canvas, onStop: why => { hint.done(); onStop && onStop(why); } });
  if (force) G.resume();
  const frame = (now) => {
    if (G.stopped) return;
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (!visible) { G.reset(); return; }
    if (!playing && !dirty && t === lastT) { G.reset(); return; }
    G.frame(now); if (G.stopped) return;
    if (playing) { t += dt * speedNow; if (t > t1) t = t0; }
    dirty = false; lastT = t;
    if (timeline && Number(timeline.value) !== t - t0) timeline.value = String(t - t0);
    const stamp = timeText(t - t0);
    if (clock && clock.textContent !== stamp) clock.textContent = stamp;
    if (timeline && timeline.getAttribute('aria-valuetext') !== stamp) timeline.setAttribute('aria-valuetext', stamp);
    const st = active.sample(t);
    robot.update(st, t / speed); contacts.forEach(update => update());
    if (!dual) follow(st);
    weld.update(active === clip ? t : 36.53, st, robot, playing ? dt : 0);
    tether.visible = clip.info.tether_snaps > 0 || !!TH;
    if (updateCable) updateCable(active, st.bracket);
    else if (tether.visible && (tetAt !== st.tet[0] || st.tet[2] > 0)) {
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
      fade.style.opacity = String(playing ? o : 0);
    }
    let idx = 0;
    while (idx + 1 < stages.length && t >= stages[idx + 1][0]) idx++;
    const title = stages[idx]?.[en ? 2 : 1];
    if ((title || st.phase) !== lastPhase || st.step !== lastStep) {
      lastPhase = title || st.phase; lastStep = st.step;
      onPhase?.(st.phase, st.step);
      if (title && phase) phase.textContent = title;
      if (chapters) Array.from(chapters.children).forEach((b, i) => b.setAttribute('aria-current', i === idx ? 'step' : 'false'));
    }
    if (!dual) hint.tick(now);
    draw();
    if (!shown) { shown = true; host.classList.add('ready'); }
  };
  host.__d3 = { cam, controls, robot, get clip() { return active; }, renderer, scene, seek: (x) => { t = Math.max(t0, Math.min(t1, x)); dirty = true; }, pause: v => setPlaying(!v), arrival, departure, get t() { return t; } };
  await breathe(); await renderer.compileAsync(scene, cam);
  last = performance.now(); requestAnimationFrame(frame);
  return { resume() { G.resume(); lastPhase = ''; dirty = true; last = performance.now(); requestAnimationFrame(frame); } };
}
export { Robot, geosFrom, geosLight, mats, LEGS };
