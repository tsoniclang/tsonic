async function* rows(): AsyncSequence<int32> { yield 1; }
function see(n: int32): void {}
export async function run(): Task<void> { let v: int32 | null = null; try { v = 1; for await (const n of rows()) {} } finally { see(v); } }