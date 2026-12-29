class T { constructor() { } @finish end(this: owned<T>): void { } }
async function pause(): Task<int32> { return 1; }
async function each(call: (a: owned<int32>, t: owned<T>) => Task<int32>): Task<int32> { return await call(1, new T()); }
export async function run(): Task<int32> { return await each(async a => { const n = await pause(); return a + n; }); }