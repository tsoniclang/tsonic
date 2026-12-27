async function pause(): Task<int32> { return 1; }
function see(n: int32): void {}
export async function run(): Task<void> { const n: int32 = 4; const f = move(async (): Task<void> => { try { await pause(); } finally { see(n); } }); await f(); }