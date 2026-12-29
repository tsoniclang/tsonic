async function pause(): Task<int32> { return 1; }
export async function f<T extends Copy>(x: T): Task<T> { const a = await pause(); return x; }