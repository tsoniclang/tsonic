class V implements ImplicitlyCopyable { n: borrow<int32, x>; constructor(x: int32) { this.n = x; } }
function look(v: V): int32 { return v.n; }
export function f(): int32 { let n: int32 = 1; const v = new V(n); const g = move(() => look(v)); n = 2; return g(); }