class A { readonly n: int32; constructor(n: int32) { this.n = n; } }
function no(n: int32): never { throw new Error("no"); }
function g(a: A): borrow<A, a> { if (a.n === 1) return no(a.n); return a; }
export function f(): int32 { return g(new A(4)).n; }