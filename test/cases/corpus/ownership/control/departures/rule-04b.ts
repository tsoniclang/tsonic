@reference class R { n: int32; constructor(n: int32) { this.n = n; } }
type P = { a: int32; b: int32 };
export function run(): boolean { const x = new R(1); const y = new R(1); return x === y; }