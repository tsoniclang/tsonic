class C { n: int32; constructor(n: int32) { this.n = n; } }
type U = { c: C, a: int32 } | { b: int32, c: C };
export function run(x: owned<U>): C { return move(x.c); }