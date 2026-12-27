class V { readonly n: borrow<int32>; constructor(n: int32) { this.n = n; } }
export function run(): int32 { const x: int32 = 4; let v = new V(x); v = new V(v.n); return v.n; }