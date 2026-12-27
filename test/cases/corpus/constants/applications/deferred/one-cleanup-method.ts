class A { v: int32; constructor(n: int32) { this.v = n; } @drop end(this: mut<A>): void { this.v = 1 / this.v; } }
function run(n: int32): int32 { const a = new A(n); return a.v; }
export const i = run(0);
export const j = run(0);