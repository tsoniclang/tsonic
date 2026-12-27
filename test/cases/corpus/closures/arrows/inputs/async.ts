async function pause(): Task<int32> { return 1; }
async function each(call: (a: owned<int32>, b: owned<int32>) => Task<int32>): Task<int32> { return await call(1, 2); }
export async function run(): Task<int32> { return await each(async a => { const n = await pause(); return a + n; }); }