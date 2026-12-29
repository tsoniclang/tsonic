class C { n: int32; constructor() { this.n = 0; } }
class V { c: borrow<C, c>; constructor(c: C) { this.c = c; } }
async function w(): Task<int32> { return 1; }
export async function f(v: owned<V>): Task<int32> { const c: borrow<C> = v.c; const a = await w(); return a + c.n; }