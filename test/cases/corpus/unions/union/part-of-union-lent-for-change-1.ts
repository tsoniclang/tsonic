class A implements ImplicitlyCopyable { readonly n: int32; constructor(n: int32) { this.n = n; } }
class B implements ImplicitlyCopyable { readonly m: int32; constructor(m: int32) { this.m = m; } }
function put(v: mut<A | string>): void { v = "text"; }
export function main(): void { let v: A | B | string = new A(3); if (is<A | string>(v)) put(v); }