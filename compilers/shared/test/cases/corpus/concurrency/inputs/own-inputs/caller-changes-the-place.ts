async function pause(): Task<int32> { return 1; }
async function f(n: int32): Task<int32> { const a = await pause(); return a + n; }
export async function g(): Task<int32> { let n: int32 = 1; const t = f(n); n = 5; return await move(t) + n; }