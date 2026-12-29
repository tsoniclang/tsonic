async function* rows(): AsyncSequence<int32> { yield 1; }
export async function run(): Task<void> { for (const n of rows()) {} }