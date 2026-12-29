async function pause(): Task<int32> { return 1; }
function same<T>(x: T, y: T): boolean { return true; }
export async function f<T>(x: T): Task<boolean> { const a = await pause(); return same(x, x); }