class Q { n: int32; constructor() { this.n = 0; } go(): int32 { return this.n; } run(k: () => void): void { k(); } }
async function w(): Task<int32> { return 1; }
export async function f(k: owned<Q>): Task<int32> { const g = move((): int32 => k.go()); const a = await w(); return a + g(); }