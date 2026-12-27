class C { n: int32; constructor(n: int32) { this.n = n; } }
type M = { c: C, k: int32 } | { c: C, k: string };
export function run(): int32 { const c = new C(1); const m: M = { c: move(c), k: "a" }; const d = new C(2); return d.n; }