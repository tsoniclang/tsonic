class V implements ImplicitlyCopyable { n: borrow<int32>; constructor(n: int32) { this.n = n; } }
function pick(given: int32): origins<V, given> { const row = { a: new V(given), b: 1 }; const { a } = row; return a; }
export function run(given: int32): int32 { return pick(given).n; }