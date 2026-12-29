async function pause(): Task<int32> { return 1; }
export function f(): (n: int32) => Task<int32> { return async (n: int32): Task<int32> => { const a = await pause(); return a + n; }; }