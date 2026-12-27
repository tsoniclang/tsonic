class A implements ImplicitlyCopyable { readonly n: int32; constructor(n: int32) { this.n = n; } }
class B implements ImplicitlyCopyable { readonly m: int32; constructor(m: int32) { this.m = m; } }
function put(v: mut<A>): void { v = new A(4); }
export function f(): int32 { let v: A | B | string = new A(3); if (is<A>(v)) put(v); return is<A>(v) ? v.n : 0; }