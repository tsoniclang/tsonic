class H { v: int32 | null; constructor(v: int32 | null) { this.v = v; } }
export function f(k: H, other: int32): int32 { const p: borrow<int32> = k.v ?? other; return p; }