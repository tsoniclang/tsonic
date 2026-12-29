class A { readonly n: int32; constructor(n: int32) { this.n = n; } }
function no(n: int32): never { throw new Error("no"); }
function h(a: int32): int32 { return a; }
function k(a: int32): boolean { return a === 1 && no(1); }
function g(a: int32): int32 { return k(a) ? 1 : a; }
export function f(): int32 { return g(2); }