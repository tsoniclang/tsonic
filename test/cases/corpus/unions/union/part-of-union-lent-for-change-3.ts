class A implements ImplicitlyCopyable { readonly n: int32; constructor(n: int32) { this.n = n; } }
class B implements ImplicitlyCopyable { readonly m: int32; constructor(m: int32) { this.m = m; } }
function set<T extends ImplicitlyCopyable>(v: mut<T>): void {}
function change<T extends ImplicitlyCopyable>(v: mut<T | B>): void { if (is<B>(v)) return; set(v); }
export function main(): void { let v: A | B = new A(3); change<A>(v); }