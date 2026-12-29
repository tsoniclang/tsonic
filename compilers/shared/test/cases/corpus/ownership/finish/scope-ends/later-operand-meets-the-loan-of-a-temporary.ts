class V { v: int32; x: mut<int32>; constructor(x: mut<int32>) { this.v = 1; this.x = x; } @drop end(this: mut<V>): void { this.x += 1; } }
function gg(x: mut<int32>): V { return new V(x); }
function see(n: int32): int32 { return n; }
export function run(): int32 { let x: int32 = 1; return see(gg(x).v) + x; }