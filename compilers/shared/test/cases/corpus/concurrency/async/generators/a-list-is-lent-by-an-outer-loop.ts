async function* rows(): AsyncSequence<int32> { yield 1; }
export async function run(items: owned<int32[]>): Task<void> { for (const item of items) { for await (const n of rows()) {} } }