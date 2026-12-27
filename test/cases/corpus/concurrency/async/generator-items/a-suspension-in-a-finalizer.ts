async function pause(): Task<int32> { return 1; }
export async function* rows(): AsyncSequence<int32> { try { yield 1; } finally { await pause(); } }