async function pause(): Task<int32> { return 1; }
export function run(): Task<void> { let n: int32 = 4; let f = move(async (): Task<void> => { n += 1; await pause(); }); return f(); }