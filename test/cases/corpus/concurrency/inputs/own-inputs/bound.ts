async function pause(): Task<int32> { return 1; }
export async function f<T extends ImplicitlyCopyable>(x: T): Task<T> { const a = await pause(); return x; }