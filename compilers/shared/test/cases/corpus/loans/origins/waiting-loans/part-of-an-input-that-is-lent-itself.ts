class P { a: int32; b: int32; constructor() { this.a = 1; this.b = 2; } get(this: mut<P>, x: int32): mut<int32> { this.a += x; return this.a; } set(this: mut<P>, x: int32): void { this.a = x; } }
function add(n: mut<int32>, x: int32): void { n += x; }
function twice(p: mut<P>): void { add(p.a, p.a + p.b); p.a += p.a; }
export function run(): int32 { let p = new P(); twice(p); return p.a; }