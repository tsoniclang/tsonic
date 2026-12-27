class P { n: int32; constructor(n: int32) { this.n = n; } }
export function run(given: P): borrow<P> { const row = { a: new P(1), b: 1 }; const { a } = row; return a; }