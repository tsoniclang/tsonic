@reference class R { n: int32; constructor(n: int32) { this.n = n; } }
function edit(a: mut<int32>): void { a += 1; }
function own(r: owned<R>): void {}
export function run(): void { let r = new R(1); edit(r.n); own(r.clone()); }