async function* rows(): AsyncSequence<int32> { yield 1; }
export function* run(): Sequence<int32> { for await (const n of rows()) yield n; }