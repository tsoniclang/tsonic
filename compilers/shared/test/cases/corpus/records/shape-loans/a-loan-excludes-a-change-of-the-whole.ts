class C { n: int32; constructor(n: int32) { this.n = n; } }
type U = { c: C, a: int32 } | { b: int32, c: C };
function both(c: C, x: mut<U>): void { x = { c: new C(1), a: 1 }; }
export function run(x: mut<U>): void { both(x.c, x); }