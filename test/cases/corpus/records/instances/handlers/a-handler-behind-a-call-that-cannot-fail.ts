class Part { n: int32; constructor(n: int32) { this.n = n; } }
function f<T>(x: T, n: int32): int32 { try { const p = new Part(n); if (has<{ v: int32 }>(x)) return x.v + p.n; return 4; } catch (e) { return 8; } }
export function run(): int32 { return f({ v: 1 }, 1) * 10 + f(1, 1); }