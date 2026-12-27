class A { readonly n: int32; constructor(n: int32) { this.n = n; } }
function no(n: int32): never { throw new Error("no"); }
function h(a: int32): int32 { return a; }
function v(a: int32): void { }
function w(a: int32): void { if (a === 1) return v(no(1)); return v(a); }
function g(a: int32): int32 { w(a); return a; }
export function f(): int32 { return g(2); }