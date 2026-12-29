class A { readonly n: int32; constructor(n: int32) { this.n = n; } }
function no(n: int32): never { throw new Error("no"); }
function g(a: int32): int32 { if (a === 1) return a === 1 ? no(1) : no(2); return a; }
export function f(): int32 { return g(2); }