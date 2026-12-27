class A { readonly n: int32; constructor(n: int32) { this.n = n; } }
function no(n: int32): never { throw new Error("no"); }
function stop(x: owned<A>): never { throw new Error("no"); }
function g(a: int32): A { const x = new A(a); if (a === 1) return stop(move(x)); return new A(3); }
export function f(): int32 { return g(2).n; }