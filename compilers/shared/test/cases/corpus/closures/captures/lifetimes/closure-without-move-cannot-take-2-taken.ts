class N { v: int32; constructor(v: int32) { this.v = v; } } function look(n: N): int32 { return n.v; } class R { n: N; constructor(n: int32) { this.n = new N(n); } @drop end(this: mut<R>): void { } }
function f(): void { let r = new R(1); let k = (): void => { const j = move((): int32 => look(r.n)); }; }
export function main(): void {}