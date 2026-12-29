class D { n: mut<int32, n>; constructor(n: mut<int32>) { this.n = n; } }
export function run(): uint32 { let x = 0; let m: D[] = []; m.push(new D(x)); m.clear(); x = 2; return m.len(); }