async function pause(): Task<int32> { return 1; }
export async function f(x: int32 | null): Task<int32> { if (x === null) return 0; const a = await pause(); return x + a; }