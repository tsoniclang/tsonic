class P { v: int32; constructor(v: int32) { this.v = v; } }
function at(p: mut<P>): borrow<int32> { return p.v; }
export function f(): int32 { let p = new P(1); const a: int32 = at(p); p.v = 9; return a * 10 + p.v; }