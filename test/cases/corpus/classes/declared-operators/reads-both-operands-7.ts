class C { n: int32; constructor(n: int32) { this.n = n; } static [operators.add](a: C, b: C): int32 { return a.n + b.n; } }
export function f(): int32 { const c = new C(1); return (c + c + 1); }