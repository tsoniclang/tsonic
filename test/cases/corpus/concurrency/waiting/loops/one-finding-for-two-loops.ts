async function pause(): Task<void> {}
class A { n: int32; constructor(n: int32) { this.n = n; } }
export async function run(m: A[][]): Task<int32> { let n: int32 = 0; for (const row of m) for (const a of row) { await pause(); n += a.n; } return n; }