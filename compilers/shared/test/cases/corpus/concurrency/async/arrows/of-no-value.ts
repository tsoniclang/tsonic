async function pause(): Task<int32> { return 1; }
export async function run(): Task<void> { const f = async (): Task<void> => { await pause(); }; await f(); }