async function w(): Task<int32> { return 1; }
export async function f(k: owned<int32>): Task<int32> { const g = move((): int32 => k); const a = await w(); return a + g(); }