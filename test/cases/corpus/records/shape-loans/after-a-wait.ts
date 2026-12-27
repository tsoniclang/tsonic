type U = { v: int32, a: int32 } | { b: int32, v: int32 };
async function pause(): Task<void> {}
async function f(x: owned<U>): Task<int32> { await pause(); return x.v; }
export async function run(): Task<int32> { return await f({ b: 1, v: 6 }); }