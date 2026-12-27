class C { n: int32; constructor(n: int32) { this.n = n; } }
type U = { c: C, a: int32 } | { b: int32, c: C };
function part(x: U): borrow<C> { return x.c; }
export function run(): int32 { const u: U = { c: new C(4), a: 1 }; return part(u).n; }