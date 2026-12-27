async function pause(): Task<int32> { return 1; }
class A { n: int32; constructor() { this.n = 1; } }
export async function run(): Task<int32> { const a = new A(); const f = move(async (): Task<int32> => { const lent: borrow<A> = a; await pause(); return lent.n; }); return await f(); }