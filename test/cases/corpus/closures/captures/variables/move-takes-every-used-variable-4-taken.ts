class N { v: int32; constructor(v: int32) { this.v = v; } } function look(n: N): int32 { return n.v; } class P { n: N; m: N; constructor(n: int32) { this.n = new N(n); this.m = new N(n); } }
function f(p: P): void { const q: borrow<N> = p.n; const k = move((): int32 => look(q)); }
export function main(): void {}