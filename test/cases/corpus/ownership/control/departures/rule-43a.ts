class E { n: mut<int32, n>; constructor(n: mut<int32>) { this.n = n; } }
export function run(): int32 { let n: int32 = 1; let e = new E(n); e.n = 3; return n; }