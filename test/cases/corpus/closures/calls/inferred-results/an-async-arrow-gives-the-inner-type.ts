function start<U>(call: () => Task<U>): Task<U> { return call(); }
export async function run(): Task<int32> { const b: boolean = await start(async () => 1 > 2); return b ? 1 : 2; }