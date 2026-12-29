class V { n: borrow<int32, n>; constructor(n: int32) { this.n = n; } }
function mk<T>(v: owned<T>, x: int32): origins<V | T, x> { return new V(x); }
export function f(): void { let r: V | boolean = true; { const k: int32 = 3; r = mk(true, k); } if (is<V>(r)) { const z = r.n; } }