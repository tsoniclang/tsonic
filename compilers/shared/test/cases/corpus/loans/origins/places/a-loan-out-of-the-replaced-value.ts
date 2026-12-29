class V { r: borrow<int32>; constructor(r: int32) { this.r = r; } }
class M { v: mut<V>; constructor(v: mut<V>) { this.v = v; } }
export function run(x: int32): int32 { let a = new V(x); let m = new M(a); m.v = new V(m.v.r); return m.v.r; }