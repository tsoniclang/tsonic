async function pause(): Task<void> {}
class A { n: int32; constructor(n: int32) { this.n = n; } }
export async function run(l: A[]): Task<int32> { let n: int32 = 0; for (const a of l) { const f = (): int32 => a.n; await pause(); n += f(); } return n; }