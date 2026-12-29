class A { readonly n: int32; constructor(n: int32) { this.n = n; } }
function no(n: int32): never { throw new Error("no"); }
function twice(n: int32): never { return no(n); }
function g(a: int32): int32 { try { twice(a); } catch (e) { return 5; } }
export function f(): int32 { return g(2); }