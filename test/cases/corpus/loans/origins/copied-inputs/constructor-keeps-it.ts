class V { n: borrow<int32, x>; constructor(x: int32) { this.n = x; } }
export function g(): int32 { let n: int32 = 1; const v = new V(n); n = 2; return v.n; }