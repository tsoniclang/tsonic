class A { readonly n: int32; constructor(n: int32) { this.n = n; } }
function no(n: int32): never { throw new Error("no"); }
function g(a: int32): int32 { try { return no(a); } catch (e) { return 7; } }
export function f(): int32 { return g(2); }