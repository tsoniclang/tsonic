class A { readonly n: int32; constructor(n: int32) { this.n = n; } }
function no(n: int32): never { throw new Error("no"); }
function h(a: int32): int32 { return a; }
function k(a: int32): int32 | null { if (a === 1) return h(no(1)); return a; }
function g(a: int32): int32 { return k(a) ?? 0; }
export function f(): int32 { return g(2); }