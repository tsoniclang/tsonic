async function* rows(): AsyncSequence<int32> { yield 1; }
export async function run(): Task<void> { try { for await (const n of rows()) {} } finally { for await (const n of rows()) {} } }