class A { readonly n: int32; constructor(n: int32) { this.n = n; } }
function no(n: int32): never { throw new Error("no"); }
function h(a: int32): int32 { return a; }
class B { readonly a: A; constructor(a: owned<A>) { this.a = move(a); } }
function k(a: int32): B { if (a === 1) return new B(new A(no(1))); return new B(new A(a)); }
function g(a: int32): int32 { return k(a).a.n; }
export function f(): int32 { return g(2); }