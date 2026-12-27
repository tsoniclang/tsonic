class V { n: borrow<int32, x>; constructor(x: int32) { this.n = x; } }
export function run(): int32 { let n: int32 = 1; const v = new V(n); const g = move(() => v.n); n = 2; return g() * 10 + n; }