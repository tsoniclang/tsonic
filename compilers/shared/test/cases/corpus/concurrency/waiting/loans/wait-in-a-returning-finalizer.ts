async function pause(): Task<void> {}
export async function run(): Task<int32> { try { return 1; } finally { await pause(); } }