async function* rows(): AsyncSequence<int32> { yield 1; }
async function pause(): Task<int32> { return 1; }
export async function run(): Task<void> { try { for await (const n of rows()) {} } catch (e) { await pause(); } }