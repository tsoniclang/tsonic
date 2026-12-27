class C { n: int32; constructor(n: int32) { this.n = n; } }
type U = { c: C, a: int32 } | { b: int32, c: C };
function set(c: mut<C>): void { c.n = 1; }
export function run(x: mut<U>): void { set(x.c); }