// Cloth in motion: a ring of spring-bone chains around the hips drives every skirt, dress, robe and coat tail.
// Each chain follows the skinned rest shape, lags behind, sags, catches the wind and is kept outside capsules around both legs.
// Only 56 points are simulated; the vertex shader spreads them smoothly over the whole garment (see materials.js, kind 'cloth').
import * as T from 'three';
export const CH = 14, ROW = 4, CY = .055;
const H = 1 / 90, K = [150, 80, 52, 38], REACH = [.05, .14, .24, .34];

export function makeCloth(u, sk, bind) {
  const n = CH * ROW, p = new Float32Array(n * 3), v = new Float32Array(n * 3), r = new Float32Array(n * 3), r0 = new Float32Array(n * 3), top = new Float32Array(CH * 3), dv = new Float32Array(n * 3), out = u.uCl.value = Array.from({ length: n }, () => new T.Vector3()); u.uClo.value = new T.Vector4(.3, -.3, 0, 0);
  const idx = {}; sk.bones.forEach((b, i) => { idx[b.name.replace(/^Bip01_?/, '')] = i; }); const LEG = ['L', 'R'].flatMap(s => [[idx[s + '_Thigh'], idx[s + '_Calf'], .088, .066], [idx[s + '_Calf'], idx[s + '_Foot'], .066, .047]]).map(([a, b, r1, r2]) => ({ a: sk.bones[a], b: sk.bones[b], r1, r2, x: 0, y: 0, z: 0, dx: 0, dy: 0, dz: 0, l: 1 }));
  let rig = null, fresh = true, acc = 0, time = 0; const M = [], P = new T.Vector3(), pel = sk.bones[idx.Pelvis], hip = new T.Vector3(), h0 = new T.Vector3(), vel = new T.Vector3();
  // rest position of one node: four bones, exactly like the graphics card does it
  const put = (o, k, nd) => { let x = 0, y = 0, z = 0; for (const [b, w] of nd.w) { P.copy(nd.p).applyMatrix4(M[b]); x += P.x * w; y += P.y * w; z += P.z * w; } o[k] = x; o[k + 1] = y; o[k + 2] = z; };
  return {
    // g = { top, hem, nodes: [chain][0..4] } of the longest swinging piece she wears, or null
    set(g) { if (g === rig) return; rig = g; fresh = true; if (!g) u.uClo.value.z = 0; else { u.uClo.value.set(g.top, g.hem, 1, 0); g.bones ??= [...new Set(g.nodes.flat().flatMap(q => q.w.map(x => x[0])))]; } }, get on() { return !!rig; },
    update(dt, floor, wind = 0, calm = 0) {
      if (!rig) return; for (const b of rig.bones) (M[b] ??= new T.Matrix4()).multiplyMatrices(sk.bones[b].matrixWorld, sk.boneInverses[b]).multiply(bind); r0.set(r);
      for (let c = 0; c < CH; c++) { put(top, c * 3, rig.nodes[c][0]); for (let j = 0; j < ROW; j++) put(r, (c * ROW + j) * 3, rig.nodes[c][j + 1]); }
      h0.copy(hip); hip.setFromMatrixPosition(pel.matrixWorld); if (fresh || h0.distanceToSquared(hip) > .5) { p.set(r); r0.set(r); v.fill(0); vel.set(0, 0, 0); fresh = false; acc = 0; } else if (dt > 0) vel.copy(hip).sub(h0).multiplyScalar(1 / dt);
      for (const q of LEG) { const a = q.a.matrixWorld.elements, b = q.b.matrixWorld.elements; q.x = a[12]; q.y = a[13]; q.z = a[14]; q.dx = b[12] - q.x; q.dy = b[13] - q.y; q.dz = b[14] - q.z; q.l = q.dx * q.dx + q.dy * q.dy + q.dz * q.dz || 1; }
      acc = Math.min(acc + dt, H * 5); const N = Math.max(1, Math.floor(acc / H)); acc -= N * H; const stiff = 1 + calm * 2.2;
      for (let s = 1; s <= N; s++) { time += H; const f = s / N, gx = Math.sin(time * 1.3) + .6 * Math.sin(time * 3.1 + 1), gz = Math.cos(time * 1.1 + 2) + .6 * Math.sin(time * 2.7);
        for (let c = 0; c < CH; c++) { let ax = top[c * 3], ay = top[c * 3 + 1], az = top[c * 3 + 2], bx = ax, by = ay, bz = az; const fl = Math.sin(time * 5.2 + c * 1.7) * .5 + .5;
          for (let j = 0; j < ROW; j++) { const i = (c * ROW + j) * 3, tx = r0[i] + (r[i] - r0[i]) * f, ty = r0[i + 1] + (r[i + 1] - r0[i + 1]) * f, tz = r0[i + 2] + (r[i + 2] - r0[i + 2]) * f, k = K[j] * stiff, d = (j + 1) / ROW;
            // spring to the rest shape, a little weight, gusts, and air that slows it down while the body moves on
            const cx = v[i] - vel.x * .82, cy = v[i + 1] - vel.y * .82, cz = v[i + 2] - vel.z * .82, D = 7.5; v[i] += ((tx - p[i]) * k - cx * D + gx * wind * d * (1.2 + fl)) * H; v[i + 1] += ((ty - p[i + 1]) * k - cy * D - 1.6 * d) * H; v[i + 2] += ((tz - p[i + 2]) * k - cz * D + gz * wind * d * (1.2 + fl)) * H;
            const ox = p[i], oy = p[i + 1], oz = p[i + 2]; let x = ox + v[i] * H, y = oy + v[i + 1] * H, z = oz + v[i + 2] * H;
            // not further from the point above than the fabric is long
            const L = Math.hypot(tx - ax, ty - ay, tz - az) * 1.03, qx = x - bx, qy = y - by, qz = z - bz, q = Math.hypot(qx, qy, qz) || 1; if (q > L) { x = bx + qx / q * L; y = by + qy / q * L; z = bz + qz / q * L; }
            // stay outside the hips and both legs
            let hx = tx - hip.x, hz = tz - hip.z; const hl = Math.hypot(hx, hz) || 1; hx /= hl; hz /= hl; const inn = (x - tx) * hx + (z - tz) * hz, lim = -.012 - .05 * j; if (inn < lim) { x += hx * (lim - inn); z += hz * (lim - inn); }
            for (const g of LEG) { let t = ((x - g.x) * g.dx + (y - g.y) * g.dy + (z - g.z) * g.dz) / g.l; if (t < -.1 || t > 1.05) continue; t = t < 0 ? 0 : t > 1 ? 1 : t; let ex = x - g.x - g.dx * t, ey = y - g.y - g.dy * t, ez = z - g.z - g.dz * t; const R = g.r1 + (g.r2 - g.r1) * t + .016, e = Math.hypot(ex, ey, ez); if (e >= R) continue; if (ex * hx + ez * hz < 0) { ex = hx; ey = 0; ez = hz; x = g.x + g.dx * t + ex * R; z = g.z + g.dz * t + ez * R; continue; } const m = (R - e) / (e || 1); x += ex * m; y += ey * m; z += ez * m; }
            if (y < floor + .012) y = floor + .012;
            const wx = x - tx, wy = y - ty, wz = z - tz, w = Math.hypot(wx, wy, wz), W = REACH[j]; if (w > W) { x = tx + wx / w * W; y = ty + wy / w * W; z = tz + wz / w * W; }
            v[i] = (x - ox) / H; v[i + 1] = (y - oy) / H; v[i + 2] = (z - oz) / H; p[i] = x; p[i + 1] = y; p[i + 2] = z; ax = tx; ay = ty; az = tz; bx = x; by = y; bz = z; } } }
      // neighbours share a little, so the fabric reads as one sheet
      for (let i = 0; i < n * 3; i++) dv[i] = p[i] - r[i]; for (let c = 0; c < CH; c++) for (let j = 0; j < ROW; j++) { const i = (c * ROW + j) * 3, a = (((c + 1) % CH) * ROW + j) * 3, b = (((c + CH - 1) % CH) * ROW + j) * 3; out[c * ROW + j].set(dv[i] * .7 + (dv[a] + dv[b]) * .15, dv[i + 1] * .7 + (dv[a + 1] + dv[b + 1]) * .15, dv[i + 2] * .7 + (dv[a + 2] + dv[b + 2]) * .15); }
    } };
}
