class C { n: int32; constructor() { this.n = 0; } }
function next(c: mut<C>): boolean { c.n += 1; return true; }
function f<T>(c: mut<C>, x: T): int32 { if (next(c) && has<{ v: int32 }>(x)) return x.v; return 0; }
export function run(): int32 { let c = new C(); const r = f(c, 1) + f(c, { v: 5 }); return c.n * 10 + r; }