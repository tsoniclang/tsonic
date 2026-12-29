@reference class R { n: int32; constructor(n: int32) { this.n = n; } }
type P = { a: int32; b: int32 };
export function run(): boolean { const x: P = {a: 1, b: 2}; const y: P = {a: 1, b: 2}; return x.a === y.a && x.b === y.b; }