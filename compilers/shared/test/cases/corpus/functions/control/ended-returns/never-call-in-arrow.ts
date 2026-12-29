class A { readonly n: int32; constructor(n: int32) { this.n = n; } }
function no(n: int32): never { throw new Error("no"); }
function run(h: (x: int32) => int32): int32 { try { return h(1); } catch (e) { return 6; } }
function g(a: int32): int32 { return run((x: int32): int32 => no(x)); }
export function f(): int32 { return g(2); }