function add(n: mut<int32>, x: int32): void { n += x; }
class C { n: int32; m: int32; constructor() { this.n = 1; this.m = 2; } }
function pick(c: mut<C>, first: boolean): mut<int32> { if (first) return c.n; return c.m; }
export function run(): int32 { let c = new C(); add(pick(c, true), c.m + 0); return c.n; }