class H { v: int32 | null; constructor(v: int32 | null) { this.v = v; } }
function pair(a: int32, b: mut<int32 | null>): void {}
export function f(flag: boolean, h: mut<H>, other: int32): void { if (h.v === null) pair((flag ? h.v : other) ?? 0, h.v); }