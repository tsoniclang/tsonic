async function pause(): Task<int32> { return 1; }
export async function run(): Task<void> { let n: int32 = 4; let f = move(async (): Task<void> => { await pause(); n = 5; }); await f(); }