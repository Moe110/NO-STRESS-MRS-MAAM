// Small animation toolkit shared by the hero and the pets: world-space bone rotation,
// two-bone inverse kinematics, look-at constraints and damped springs. No per-frame allocations.
import * as T from 'three';

const q0 = new T.Quaternion(), q1 = new T.Quaternion(), m0 = new T.Matrix4();
const A = new T.Vector3(), B = new T.Vector3(), C = new T.Vector3(), D = new T.Vector3(), ab = new T.Vector3(), ac = new T.Vector3(), at = new T.Vector3(), ax = new T.Vector3();
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const damp = (dt, rate) => 1 - Math.exp(-dt * rate);
export const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

const worldQ = (o, out) => { m0.extractRotation(o.matrixWorld); return out.setFromRotationMatrix(m0); };
// rotate a bone around an axis given in world space, then refresh everything below it
export function rotW(bone, axis, angle) {
  if (!angle) return;
  worldQ(bone.parent, q0); q1.setFromAxisAngle(axis, angle);
  // local = parent^-1 * delta * parent * local
  q1.multiply(q0); q0.invert().multiply(q1); bone.quaternion.premultiply(q0); bone.updateMatrix(); bone.updateWorldMatrix(false, true);
}
const ang = (u, v) => Math.acos(clamp(u.dot(v) / (u.length() * v.length() + 1e-9), -1, 1));
// classic analytic two-bone solve: root/mid/end bones, target in world space, pole = preferred bend direction
export function ik2(root, mid, end, target, pole) {
  A.setFromMatrixPosition(root.matrixWorld); B.setFromMatrixPosition(mid.matrixWorld); C.setFromMatrixPosition(end.matrixWorld);
  const la = A.distanceTo(B), lb = B.distanceTo(C), d = clamp(at.copy(target).sub(A).length(), Math.abs(la - lb) + .001, (la + lb) * .9995);
  ab.copy(B).sub(A); ac.copy(C).sub(A); ax.crossVectors(ac, ab); if (ax.lengthSq() < 1e-8) ax.crossVectors(ac, pole); ax.normalize();
  const h0 = ang(ac, ab), h1 = Math.acos(clamp((la * la + d * d - lb * lb) / (2 * la * d), -1, 1));
  at.copy(A).sub(B); D.copy(C).sub(B); const k0 = ang(at, D), k1 = Math.acos(clamp((la * la + lb * lb - d * d) / (2 * la * lb), -1, 1));
  rotW(root, ax, h1 - h0); rotW(mid, ax, k1 - k0);
  // swing the straightened chain onto the target
  A.setFromMatrixPosition(root.matrixWorld); C.setFromMatrixPosition(end.matrixWorld); ac.copy(C).sub(A).normalize(); at.copy(target).sub(A).normalize();
  ax.crossVectors(ac, at); const s = ax.length(); if (s > 1e-6) rotW(root, ax.multiplyScalar(1 / s), Math.atan2(s, ac.dot(at)));
}
// damped spring with inertia: `p` follows `rest`, reacting to how the anchor accelerates
export class Spring {
  constructor(k = 90, c = 9, max = .15) { this.k = k; this.c = c; this.max = max; this.p = new T.Vector3(); this.v = new T.Vector3(); this.a0 = new T.Vector3(); this.va = new T.Vector3(); this.on = false; }
  update(dt, anchor, gain = 1) {
    if (!this.on) { this.on = true; this.a0.copy(anchor); return this.p; }
    if (dt < 1e-4) return this.p;
    A.copy(anchor).sub(this.a0).multiplyScalar(1 / dt); this.a0.copy(anchor); if (A.lengthSq() > 900) A.set(0, 0, 0);
    B.copy(A).sub(this.va).multiplyScalar(gain); this.va.copy(A); // change in anchor velocity becomes an opposite kick
    this.v.sub(B); let h = dt; const n = Math.ceil(dt * 120); h /= n;
    for (let i = 0; i < n; i++) { this.v.addScaledVector(this.p, -this.k * h).multiplyScalar(Math.max(0, 1 - this.c * h)); this.p.addScaledVector(this.v, h); }
    const l = this.p.length(); if (l > this.max) this.p.multiplyScalar(this.max / l); return this.p;
  }
}
// scalar spring, handy for ears, tails and bouncy UI
export class Spring1 { constructor(k = 120, c = 10) { this.k = k; this.c = c; this.x = 0; this.v = 0; } update(dt, target) { const n = Math.max(1, Math.ceil(dt * 120)), h = dt / n; for (let i = 0; i < n; i++) { this.v += (target - this.x) * this.k * h; this.v *= Math.max(0, 1 - this.c * h); this.x += this.v * h; } return this.x; } }
