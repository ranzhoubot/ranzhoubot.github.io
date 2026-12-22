export const plain = async (url) => { const r = await fetch(url); if (!r.ok) throw new Error(url + ' ' + r.status); return new Uint8Array(await r.arrayBuffer()); };
const gunzip = (buf) => new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(), zipped = (b) => b[0] === 0x1f && b[1] === 0x8b;
export function unpack(ab) {
  const u = new Uint8Array(ab), dv = new DataView(ab);
  if (dv.getUint32(0, true) !== 0x31505a52) return ab;
  const hl = dv.getUint32(4, true), { size, segs } = JSON.parse(new TextDecoder().decode(u.subarray(8, 8 + hl))), out = new ArrayBuffer(size), A = { f32: Float32Array, i16: Int16Array, i8: Int8Array, u16: Uint16Array, u32: Uint32Array }; let p = 8 + hl;
  for (const s of segs) {
    const n = s.n, C = s.b.length, v = new A[s.t](out, s.o, n * C);
    for (let c = 0; c < C; c++) {
      const b = s.b[c], q = Array.isArray(s.q) ? s.q[c] : s.q; let a = 0, d = 0, hi = 0;
      for (let i = 0; i < n; i++) {
        let x = u[p + i]; if (b > 1) x += u[p + n + i] * 256; if (b > 2) x += u[p + 2 * n + i] * 65536; if (b > 3) x += u[p + 3 * n + i] * 16777216;
        if (s.w) { v[i] = hi - x; if (!x) hi++; continue; }
        x = x % 2 ? -(x + 1) / 2 : x / 2;
        if (s.s) { d += x; a += d; } else a += x;
        v[i * C + c] = q ? a * q : a;
      }
      p += n * b;
    }
  }
  return out;
}
export function unmesh(ab, { raw = false } = {}) {
  const u = new Uint8Array(ab), dv = new DataView(ab), hl = dv.getUint32(4, true), H = JSON.parse(new TextDecoder().decode(u.subarray(8, 8 + hl))), un = (x) => (x & 1 ? -(x + 1) / 2 : x / 2); let at = 8 + hl;
  if (H.clip) {
    const { n, q, b } = H.clip, C = q.length, F = new Float32Array(n * C);
    for (let c = 0; c < C; c++) { let a = 0, d = 0; for (let i = 0; i < n; i++) { let x = 0; for (let k = b[c]; k--;) x = x * 256 + u[at + k * n + i]; d += un(x); a += d; F[i * C + c] = a * q[c]; } at += n * b[c]; }
    H.frames = F; return H;
  }
  if (H.env) {
    const { w, h } = H.env; H.px = H.env.b.map((b) => { const v = new Int32Array(w * h); let i = 0; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++, i++) { let z = 0; for (let k = b; k--;) z = z * 256 + u[at + k * w * h + i]; v[i] = un(z) + (x ? v[i - 1] : y ? v[i - w] : 0); } at += w * h * b; return v; });
    for (let i = 0; i < w * h; i++) { H.px[1][i] += H.px[0][i]; H.px[2][i] += H.px[0][i]; } return H;
  }
  const S = {}; for (const [name, n, b] of H.streams) { const v = new Int32Array(n); for (let i = 0; i < n; i++) { let x = 0; for (let k = b; k--;) x = x * 256 + u[at + k * n + i]; v[i] = x; } S[name] = v; at += n * b; }
  const { ops, ex, x: X, y: Y, z: Z } = S, R = H.recent, mtf = new Int32Array(R), st = H.step; let o = 0, e = 0, r = 0;
  H.meshes = H.meshes.map(([nv, nf]) => {
    const Q = new Int32Array(nv * 3), T = new Uint32Array(nf * 3), stack = []; let hi = 0, m = 0, f = 0, lx = 0, ly = 0, lz = 0;
    const corner = (op, gx, gy, gz) => {
      let w, i;
      if (op === 1) { w = hi++; Q[w * 3] = gx + un(X[r]); Q[w * 3 + 1] = gy + un(Y[r]); Q[w * 3 + 2] = gz + un(Z[r++]); i = m < R ? m++ : R - 1; }
      else if (op < 2 + R) { i = op - 2; w = mtf[i]; } else { w = hi - ex[e++]; i = m < R ? m++ : R - 1; }
      for (; i > 0; i--) mtf[i] = mtf[i - 1];
      mtf[0] = w; lx = Q[w * 3]; ly = Q[w * 3 + 1]; lz = Q[w * 3 + 2]; return w;
    };
    while (f < nf) {
      if (!stack.length) { const a = corner(ops[o++], lx, ly, lz), b = corner(ops[o++], lx, ly, lz), c = corner(ops[o++], lx, ly, lz); T[f * 3] = a; T[f * 3 + 1] = b; T[f * 3 + 2] = c; f++; stack.push(b, a, c, a, c, b, c, b, a); continue; }
      const d = stack.pop(), b = stack.pop(), a = stack.pop(), op = ops[o++]; if (!op) continue;
      const c = corner(op, Q[a * 3] + Q[b * 3] - Q[d * 3], Q[a * 3 + 1] + Q[b * 3 + 1] - Q[d * 3 + 1], Q[a * 3 + 2] + Q[b * 3 + 2] - Q[d * 3 + 2]);
      T[f * 3] = a; T[f * 3 + 1] = b; T[f * 3 + 2] = c; f++; stack.push(a, c, b, c, b, a);
    }
    if (!raw) return soften(Q, T, st);
    return { pos: Float64Array.from(Q, (v) => v * st), idx: T };
  });
  return H;
}
export function soften(Q, T, st, cos = 0.79) {
  const nv = Q.length / 3, nc = T.length, nf = nc / 3, N = new Float32Array(nc), L = new Float32Array(nf), head = new Uint32Array(nv + 1), cor = new Uint32Array(nc);
  for (let f = 0; f < nf; f++) {
    const a = T[f * 3] * 3, b = T[f * 3 + 1] * 3, c = T[f * 3 + 2] * 3, ux = Q[b] - Q[a], uy = Q[b + 1] - Q[a + 1], uz = Q[b + 2] - Q[a + 2], vx = Q[c] - Q[a], vy = Q[c + 1] - Q[a + 1], vz = Q[c + 2] - Q[a + 2];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = Math.sqrt(x * x + y * y + z * z) || 1; N[f * 3] = x / l; N[f * 3 + 1] = y / l; N[f * 3 + 2] = z / l; L[f] = l;
  }
  for (let i = 0; i < nc; i++) head[T[i] + 1]++;
  for (let v = 0; v < nv; v++) head[v + 1] += head[v];
  const at = head.slice(0, nv); for (let i = 0; i < nc; i++) cor[at[T[i]]++] = i;
  const idx = new Uint32Array(nc), from = new Uint32Array(nc), nrm = new Float32Array(nc * 3), grp = new Uint32Array(nc), mine = new Uint8Array(nc); let n = 0, G = 0;
  for (let v = 0; v < nv; v++) for (let s = head[v]; s < head[v + 1]; s++) {
    if (mine[cor[s]]) continue;
    grp[0] = cor[s]; G = 1; mine[cor[s]] = 1; let x = 0, y = 0, z = 0;
    for (let g = 0; g < G; g++) {
      const i = grp[g], f = (i / 3) | 0, k = i % 3, p = T[f * 3 + (k + 1) % 3], q = T[f * 3 + (k + 2) % 3], l = L[f]; x += N[f * 3] * l; y += N[f * 3 + 1] * l; z += N[f * 3 + 2] * l; idx[i] = n;
      for (let t = s + 1; t < head[v + 1]; t++) {
        const j = cor[t]; if (mine[j]) continue;
        const h = (j / 3) | 0, m = j % 3, a = T[h * 3 + (m + 1) % 3], b = T[h * 3 + (m + 2) % 3]; if (a !== p && a !== q && b !== p && b !== q) continue;
        if (N[f * 3] * N[h * 3] + N[f * 3 + 1] * N[h * 3 + 1] + N[f * 3 + 2] * N[h * 3 + 2] > cos) { mine[j] = 1; grp[G++] = j; }
      }
    }
    const l = Math.sqrt(x * x + y * y + z * z) || 1; nrm[n * 3] = x / l; nrm[n * 3 + 1] = y / l; nrm[n * 3 + 2] = z / l; from[n++] = v;
  }
  const pos = new Float32Array(n * 3); for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) pos[i * 3 + c] = Q[from[i] * 3 + c] * st;
  return { pos, nrm: nrm.slice(0, n * 3), idx: n < 65536 ? new Uint16Array(idx) : idx };
}
export const light = () => matchMedia('(max-width: 760px)').matches && typeof DecompressionStream === 'function';
export async function loadLight(url, get = plain) {
  const buf = await get(url); return unmesh(zipped(buf) ? await gunzip(buf) : buf.buffer);
}
export async function load(url, get = plain) {
  if (typeof DecompressionStream !== 'function') return unpack((await get(url)).buffer);
  const buf = await get(url.replace(/\.bin$/, '.rz')).catch(() => get(url));
  return unpack(zipped(buf) ? await gunzip(buf) : buf.buffer);
}
export function guard({ renderer, host, canvas, onStop }) {
  const mobile = matchMedia('(max-width: 760px)').matches, top = Math.min(devicePixelRatio || 1, mobile ? 2.25 : 1.75);
  const steps = (mobile ? [top, 1.5, 1.25, 1] : [top, 1.25, 1, 0.75]).filter((x, i) => i === 0 || x < top - 0.05);
  let lvl = 0, n = 0, sum = 0, skip = 2, bad = 0, low = 0, last = 0, k = 0, was = 0, from = 0, fixed = false, force = false, stopped = false;
  const apply = () => { renderer.setPixelRatio(steps[lvl]); host.dataset.lvl = `${lvl + 1}/${steps.length}`; };
  const stop = (why) => { if (stopped) return; stopped = true; onStop && onStop(why); };
  apply(); renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = true;
  canvas.addEventListener('webglcontextlost', () => stop('fail'));
  const draw = renderer.render.bind(renderer), tiny = document.createElement('canvas'); tiny.width = tiny.height = 16; let drawn = 0, empty = 0;
  const flat = () => {
    const c = tiny.getContext('2d', { willReadFrequently: true }); if (!c) return false;
    c.clearRect(0, 0, 16, 16); c.drawImage(canvas, 0, 0, 16, 16);
    const d = c.getImageData(0, 0, 16, 16).data; for (let i = 4; i < d.length; i++) if (Math.abs(d[i] - d[i % 4]) > 3) return false;
    return true;
  };
  renderer.render = (...a) => { draw(...a); if (drawn > 12 || renderer.getRenderTarget()) return; drawn++; if ((drawn === 4 || drawn === 12) && flat() && ++empty === 2) stop('fail'); };
  return {
    get stopped() { return stopped; },
    reset() { skip = 2; n = sum = bad = 0; },
    resume() { force = true; stopped = false; this.reset(); },
    frame(now) {
      const dt = now - last; last = now;
      renderer.shadowMap.needsUpdate = k++ % Math.max(1, mobile ? lvl : lvl + 1) === 0;
      if (skip > 0) { skip--; return; }
      bad = dt > 600 ? bad + 2 : dt > 250 ? bad + 1 : 0;
      if (bad >= 4 && !force) { stop('slow'); return; }
      sum += dt; n++;
      if (sum < 1000 || n < 4) return;
      const fps = 1000 * n / sum; n = sum = 0;
      if (was) { if (fps < was * 1.15) { lvl = from; fixed = true; apply(); skip = 3; } was = 0; if (fixed) return; }
      const slow = !fixed && fps < (lvl ? 27 : 40) && !(fps > 29 && fps < 31);
      if (slow && lvl < steps.length - 1) { was = fps; from = lvl; lvl = Math.min(steps.length - 1, lvl + (fps < 15 ? 2 : 1)); apply(); skip = 3; low = 0; return; }
      low = fps < 9 ? low + 1 : 0;
      if (low >= 3 && !force) stop('slow');
    },
  };
}
