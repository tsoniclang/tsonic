async function* rows(): AsyncSequence<int32> { yield 1; }
export function run(): void { for await (const n of rows()) {} }