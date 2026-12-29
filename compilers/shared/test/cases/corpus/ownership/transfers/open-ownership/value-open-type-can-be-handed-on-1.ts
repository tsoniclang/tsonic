class P { v: int32; constructor(v: int32) { this.v = v; } }
function pass<T>(x: owned<T>): T { return move(x); }
export function f(n: int32): int32 { const p = pass(new P(n)); return p.v + pass(n); }