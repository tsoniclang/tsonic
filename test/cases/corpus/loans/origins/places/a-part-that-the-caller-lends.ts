class P { n: int32; constructor(n: int32) { this.n = n; } }
function part(row: { a: P, b: int32 }): borrow<P> { const { a } = row; return a; }
export function run(given: int32): int32 { return part({ a: new P(given), b: 1 }).n; }