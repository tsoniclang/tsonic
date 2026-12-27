class Part { n: int32; constructor(n: int32) { this.n = n; } }
function f<T>(x: T, p: mut<Part>): int32 { try { if (has<{ v: int32 }>(x)) return x.v + p.n; p.n += 1; } catch (e) { return 8; } finally { p.n += 10; } return p.n; }
export function run(): int32 { let p = new Part(1); const r = f({ v: 1 }, p) * 100 + f(1, p); return r * 100 + p.n; }