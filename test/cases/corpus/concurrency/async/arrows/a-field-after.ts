async function pause(): Task<int32> { return 1; }
class A { n: int32; constructor() { this.n = 1; } }
function see(a: A): int32 { return a.n; }
export async function run(): Task<int32> { const a = new A(); const f = move(async (): Task<int32> => { await pause(); return see(a); }); return await f(); }