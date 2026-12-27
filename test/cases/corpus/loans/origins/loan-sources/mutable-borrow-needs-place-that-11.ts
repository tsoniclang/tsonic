class P { v: int32; constructor(v: int32) { this.v = v; } }
export function f(q: boolean): int32 { let a = new P(1); let b = new P(2); { let c: mut<P> = q ? a : b; c.v = 5; } return a.v * 10 + b.v; }