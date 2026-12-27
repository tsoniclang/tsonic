class P { v: int32; constructor(v: int32) { this.v = v; } }
function at(p: mut<P>): mut<int32> { return p.v; }
export function f(): int32 { let p = new P(1); { let a: mut<int32> = at(p); a = 7; } return p.v; }