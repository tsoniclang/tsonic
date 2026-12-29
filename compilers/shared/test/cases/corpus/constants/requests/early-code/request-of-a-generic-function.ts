class A<N extends comptime<int32>> { x: int32; constructor() { this.x = 0; } @drop end(this: mut<A<N>>): void { this.x = comptime(N + 1); } }
function made(): int32 { const a = new A<2>(); return 5; }
export function run(): uint32 { const n = comptime(uint32(made())); const b = new int32[n](); return n; }