const four: int32 = two() + 2; function two(): int32 { return 2; }
class A { x: int32; constructor() { this.x = 0; } @drop end(this: mut<A>): void { this.x = comptime(four + 1); } }
function made(): int32 { const a = new A(); return 5; }
export function run(): uint32 { const n = comptime(uint32(made())); const b = new int32[n](); return n; }