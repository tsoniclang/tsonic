class C { n: int32; constructor() { this.n = 0; } }
class V { c: borrow<C, c>; constructor(c: C) { this.c = c; } }
async function w(): Task<int32> { return 1; }
function two(a: C, b: int32): int32 { return b; }
export async function f(d: owned<V>): Task<int32> { return two(new V(d.c).c, await w()); }