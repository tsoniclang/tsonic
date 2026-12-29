class Part { readonly n: int32; constructor(n: int32) { this.n = n; } }
function make(n: int32): Part { throw new Error("never"); }
function f<T>(x: T): int32 { if (has<{ v: int32 }>(x)) { const p: Part = make(x.v); return p.n; } return 6; }
export function run(): int32 { try { return f({ v: 1 }); } catch (e) { return 8; } }