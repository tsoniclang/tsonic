async function pause(): Task<int32> { return 1; }
class V implements ImplicitlyCopyable { n: borrow<int32, x>; constructor(x: int32) { this.n = x; } }
export async function f(v: V): Task<int32> { const a = await pause(); return a + v.n; }