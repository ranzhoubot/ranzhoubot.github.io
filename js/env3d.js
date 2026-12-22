import * as THREE from './three/v3d.js';
import { light, loadLight } from './guard3d.js';
const half = (v) => { if (v < 6.2e-5) return 0; const e = Math.floor(Math.log2(v)); return ((e + 15) << 10) + Math.min(1023, Math.round((v / 2 ** e - 1) * 1024)); };
export async function envMap(renderer, base, get) {
  if (light()) {
    try {
      const { env, px } = await loadLight(new URL('../env-m.rz', base).href, get), a = new Uint16Array(env.w * env.h * 4).fill(half(1));
      const lut = new Map(), H = (v) => { let x = lut.get(v); if (x === undefined) lut.set(v, x = v ? half(2 ** ((v - 1) / env.k + env.lo)) : 0); return x; };
      for (let i = 0; i < env.w * env.h; i++) for (let c = 0; c < 3; c++) a[i * 4 + c] = H(px[c][i]);
      const t = new THREE.DataTexture(a, env.w, env.h, THREE.RGBAFormat, THREE.HalfFloatType, THREE.CubeUVReflectionMapping);
      t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
    } catch (e) { console.warn(e); }
  }
  const pm = new THREE.PMREMGenerator(renderer), t = pm.fromScene(new THREE.RoomEnvironment(), 0.04).texture; pm.dispose(); return t;
}
export async function precompile(renderer, scene, cam, env, mats) {
  const g = new THREE.BufferGeometry(), G = new THREE.Group(); for (const n of ['position', 'normal']) g.setAttribute(n, new THREE.BufferAttribute(new Float32Array(9), 3));
  for (const m of mats) G.add(new THREE.Mesh(g, m));
  scene.environment = await env; renderer.compile(G, cam, scene);
}
