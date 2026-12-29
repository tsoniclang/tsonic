async function* rows(): AsyncSequence<int32> { yield 1; }
export async function run(): Task<void> { const all = rows(); for await (const n of all) {} }